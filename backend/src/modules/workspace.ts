import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Param,
  Req,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { z } from "zod";
import * as argon2 from "argon2";
import sharp from "sharp";
import { Db } from "../db";
import { AuthGuard, AuthRequest, Permit, publicUser } from "../auth";
import { audit, found, json } from "../common";
import { roles, Thresholds } from "../domain";
import { deriveAlerts } from "../alerts";
const text = z.string().trim().min(3).max(2000);
const short = text.max(200);
const date = z.iso.datetime();
const settings = z.object({
  name: short,
  thresholds: z
    .object({
      low: z.number().int().min(1),
      moderate: z.number().int(),
      high: z.number().int().max(24),
    })
    .refine(
      (v) => v.low < v.moderate && v.moderate < v.high,
      "Los umbrales deben ser crecientes",
    ),
  categories: z.array(short).min(1).max(30),
  reviewDays: z.number().int().min(1).max(365),
});
@Controller()
@UseGuards(AuthGuard)
export class WorkspaceController {
  constructor(private db: Db) {}
  @Get("state") async state(@Req() req: AuthRequest) {
    const workspaceId = req.user.workspaceId;
    const where = { workspaceId };
    const [
      workspace,
      projects,
      risks,
      assets,
      dependencies,
      controls,
      actions,
      issues,
      scenarios,
      decisions,
      reports,
    ] = await Promise.all([
      this.db.workspace.findUnique({
        where: { id: workspaceId },
        select: { id: true, name: true, config: true },
      }),
      this.db.project.findMany({ where }),
      this.db.risk.findMany({
        where,
        include: {
          project: true,
          asset: true,
          assessments: { orderBy: { createdAt: "desc" } },
          controls: true,
        },
        orderBy: { code: "asc" },
      }),
      this.db.asset.findMany({
        where,
        include: { project: true },
        orderBy: { code: "asc" },
      }),
      this.db.dependency.findMany({ where }),
      this.db.control.findMany({
        where,
        include: {
          assessments: { orderBy: { createdAt: "desc" } },
          risks: true,
        },
        orderBy: { code: "asc" },
      }),
      this.db.responseAction.findMany({
        where,
        include: { risk: { select: { code: true, title: true } } },
        orderBy: { dueAt: "asc" },
      }),
      this.db.issue.findMany({
        where,
        include: { risk: { select: { code: true, title: true } } },
        orderBy: { createdAt: "desc" },
      }),
      this.db.scenario.findMany({ where, orderBy: { createdAt: "desc" } }),
      this.db.decision.findMany({
        where,
        include: { risk: { select: { code: true, title: true } } },
        orderBy: { createdAt: "desc" },
      }),
      this.db.report.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    ]);
    const notifications =
      (req.user.preferences as { notifications?: Record<string, boolean> })
        .notifications ?? {};
    const alertItems = deriveAlerts(
      risks,
      actions,
      controls,
      issues,
      (workspace?.config as { thresholds?: Thresholds }).thresholds,
    ).filter((a) => notifications[a.type] !== false);
    return {
      alerts: alertItems,
      workspace,
      projects,
      risks,
      assets,
      dependencies,
      controls,
      actions,
      issues,
      scenarios,
      decisions,
      reports,
    };
  }
  @Patch("profile") async profile(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        name: short,
        title: z.string().max(100),
        department: z.string().max(100),
        avatar: z.string().max(400000).nullable().optional(),
      })
      .parse(body);
    if (v.avatar) {
      if (
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v.avatar)
      )
        throw new BadRequestException("Solo se admiten PNG, JPEG y WebP");
      const bytes = Buffer.from(v.avatar.split(",")[1], "base64");
      const valid =
        bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
        (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
        (bytes.subarray(0, 4).toString() === "RIFF" &&
          bytes.subarray(8, 12).toString() === "WEBP");
      if (!valid)
        throw new BadRequestException("El contenido de la imagen no es válido");
      if (bytes.length > 250000)
        throw new BadRequestException("La imagen supera 250 KB");
      try {
        const photo = await sharp(bytes, { limitInputPixels: 16000000 })
          .rotate()
          .resize(256, 256, { fit: "cover", withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        v.avatar = "data:image/webp;base64," + photo.toString("base64");
      } catch {
        throw new BadRequestException(
          "No se puede decodificar la imagen o supera 16 megapíxeles",
        );
      }
    }
    return publicUser(
      await this.db.user.update({ where: { id: req.user.id }, data: v }),
    );
  }
  @Patch("preferences") async preferences(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        theme: z.enum(["dark", "light", "system"]).optional(),
        density: z.enum(["comfortable", "compact"]).optional(),
        collapsed: z.boolean().optional(),
        acknowledged: z.array(z.string()).max(1000).optional(),
        savedView: z.record(z.string(), z.unknown()).optional(),
        notifications: z
          .partialRecord(
            z.enum([
              "critical",
              "increase",
              "review",
              "overdue",
              "control",
              "issue",
            ]),
            z.boolean(),
          )
          .optional(),
      })
      .parse(body);
    const previous = req.user.preferences as Record<string, unknown>;
    return publicUser(
      await this.db.user.update({
        where: { id: req.user.id },
        data: { preferences: json({ ...previous, ...v }) },
      }),
    );
  }
  @Patch("settings") @Permit("config.write") async settings(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = settings.parse(body);
    return this.db.$transaction(async (tx) => {
      const before = found(
        await tx.workspace.findUnique({ where: { id: req.user.workspaceId } }),
      );
      const { name, ...config } = v;
      const after = await tx.workspace.update({
        where: { id: before.id },
        data: { name, config: json(config) },
      });
      await audit(
        tx,
        before.id,
        req.user.name,
        "Configurar",
        "Workspace",
        before.id,
        before,
        after,
      );
      return after;
    });
  }
  @Get("users") @Permit("user.manage") async users(@Req() req: AuthRequest) {
    return (
      await this.db.user.findMany({
        where: { workspaceId: req.user.workspaceId },
      })
    ).map(publicUser);
  }
  @Post("users") @Permit("user.manage") async createUser(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        email: z.email().max(254),
        name: short,
        role: z.enum(roles),
        password: z.string().min(12).max(128),
      })
      .parse(body);
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: v.email.toLowerCase(),
          name: v.name,
          role: v.role,
          passwordHash: await argon2.hash(v.password, {
            type: argon2.argon2id,
          }),
          workspaceId: req.user.workspaceId,
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Crear usuario",
        "User",
        user.id,
        null,
        { email: user.email, role: user.role },
      );
      return publicUser(user);
    });
  }
  @Patch("users/:id") @Permit("user.manage") async user(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    if (id === req.user.id)
      throw new BadRequestException("No puedes modificar tus propios permisos");
    const v = z
      .object({ role: z.enum(roles), active: z.boolean() })
      .parse(body);
    found(
      await this.db.user.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id }, data: v });
      await tx.session.deleteMany({ where: { userId: id } });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Permisos",
        "User",
        id,
        null,
        v,
      );
      return publicUser(u);
    });
  }
  @Get("audit") @Permit("audit") events(@Req() req: AuthRequest) {
    return this.db.auditEvent.findMany({
      where: { workspaceId: req.user.workspaceId },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }
  @Post("assets") @Permit("dependency.write") async asset(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        name: short,
        type: short,
        description: text,
        owner: short,
        criticality: z.number().int().min(1).max(5),
        projectId: z.string(),
      })
      .parse(body);
    found(
      await this.db.project.findFirst({
        where: { id: v.projectId, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const a = await tx.asset.create({
        data: {
          ...v,
          workspaceId: req.user.workspaceId,
          code: `AS-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Crear",
        "Asset",
        a.id,
        null,
        a,
      );
      return a;
    });
  }
  @Post("controls") @Permit("control.write") async control(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        name: short,
        objective: text,
        type: z.enum(["Preventivo", "Detectivo", "Correctivo"]),
        owner: short,
        procedure: text,
        frequency: short,
        reviewAt: date,
        riskIds: z.array(z.string()).min(1),
      })
      .parse(body);
    if (
      (await this.db.risk.count({
        where: { id: { in: v.riskIds }, workspaceId: req.user.workspaceId },
      })) !== v.riskIds.length
    )
      throw new BadRequestException("Riesgos no autorizados");
    const { riskIds, ...data } = v;
    return this.db.$transaction(async (tx) => {
      const c = await tx.control.create({
        data: {
          ...data,
          reviewAt: new Date(v.reviewAt),
          workspaceId: req.user.workspaceId,
          code: `CT-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
          risks: { create: riskIds.map((riskId) => ({ riskId })) },
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Crear",
        "Control",
        c.id,
        null,
        c,
      );
      return c;
    });
  }
  @Post("controls/:id/assessments")
  @Permit("control.write")
  async assessControl(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        result: z.enum([
          "Efectivo",
          "Parcialmente efectivo",
          "Inefectivo",
          "No evaluado",
        ]),
        design: z.enum(["Adecuado", "Inadecuado", "No evaluado"]),
        criterion: text,
        evidence: text,
        observations: text,
      })
      .parse(body);
    found(
      await this.db.control.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const a = await tx.controlAssessment.create({
        data: { ...v, controlId: id, evaluator: req.user.name },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Evaluar",
        "Control",
        id,
        null,
        a,
      );
      return a;
    });
  }
  @Post("actions") @Permit("action.write") async action(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        riskId: z.string(),
        title: short,
        owner: short,
        strategy: z.enum(["Evitar", "Mitigar", "Transferir", "Aceptar"]),
        expectedResult: text,
        dueAt: date,
        cost: z.number().min(0).max(1e10).optional(),
      })
      .parse(body);
    found(
      await this.db.risk.findFirst({
        where: { id: v.riskId, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const a = await tx.responseAction.create({
        data: {
          ...v,
          workspaceId: req.user.workspaceId,
          dueAt: new Date(v.dueAt),
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Crear",
        "ResponseAction",
        a.id,
        null,
        a,
      );
      return a;
    });
  }
  @Patch("actions/:id") @Permit("action.write") async actionUpdate(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        status: z.enum(["Pendiente", "En curso", "Completada"]),
        evidence: text,
      })
      .parse(body);
    const before = found(
      await this.db.responseAction.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    if (v.status === "Completada" && !before.approvedBy)
      throw new BadRequestException(
        "El plan debe aprobarse antes de completar la acción",
      );
    return this.db.$transaction(async (tx) => {
      const after = await tx.responseAction.update({ where: { id }, data: v });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Actualizar",
        "ResponseAction",
        id,
        before,
        after,
      );
      return after;
    });
  }
  @Post("actions/:id/approve") @Permit("risk.approve") async approve(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z.object({ justification: text.min(12) }).parse(body);
    const a = found(
      await this.db.responseAction.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const updated = await tx.responseAction.update({
        where: { id },
        data: { approvedBy: req.user.name },
      });
      await tx.decision.create({
        data: {
          workspaceId: req.user.workspaceId,
          riskId: a.riskId,
          type: "Aprobación de respuesta",
          justification: v.justification,
          participants: req.user.name,
          actor: req.user.name,
          nextReview: a.dueAt,
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Aprobar",
        "ResponseAction",
        id,
        a,
        updated,
      );
      return updated;
    });
  }
  @Patch("issues/:id") @Permit("issue.write") async issue(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        status: z.enum(["Abierta", "En resolución", "Cerrada"]),
        resolution: text.min(12),
      })
      .parse(body);
    const before = found(
      await this.db.issue.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const after = await tx.issue.update({
        where: { id },
        data: { ...v, closedAt: v.status === "Cerrada" ? new Date() : null },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Resolver",
        "Issue",
        id,
        before,
        after,
      );
      return after;
    });
  }
  @Post("decisions") @Permit("risk.approve") async decision(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        riskId: z.string(),
        type: z.enum([
          "Revisión periódica",
          "Revisión de cierre",
          "Escalado",
          "Tratamiento",
        ]),
        justification: text.min(12),
        participants: short,
        nextReview: date,
      })
      .parse(body);
    found(
      await this.db.risk.findFirst({
        where: { id: v.riskId, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const d = await tx.decision.create({
        data: {
          ...v,
          nextReview: new Date(v.nextReview),
          workspaceId: req.user.workspaceId,
          actor: req.user.name,
        },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Decidir",
        "Decision",
        d.id,
        null,
        d,
      );
      return d;
    });
  }
}
