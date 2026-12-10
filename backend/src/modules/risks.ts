import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  BadRequestException,
  ConflictException,
} from "@nestjs/common";
import { z } from "zod";
import { Db } from "../db";
import { AuthGuard, AuthRequest, Permit } from "../auth";
import { audit, found } from "../common";
import { exposure, transitions } from "../domain";
const text = z.string().trim().min(3).max(2000);
const date = z.iso.datetime();
const riskInput = z.object({
  title: text.max(200),
  cause: text,
  event: text,
  consequence: text,
  category: text.max(100),
  owner: text.max(100),
  projectId: z.string(),
  assetId: z.string().nullable().optional(),
  reviewAt: date,
  strategy: z
    .enum(["Evitar", "Mitigar", "Transferir", "Aceptar"])
    .default("Mitigar"),
});
@Controller("risks")
@UseGuards(AuthGuard)
export class RisksController {
  constructor(private db: Db) {}
  @Get(":id") async detail(@Req() req: AuthRequest, @Param("id") id: string) {
    return found(
      await this.db.risk.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
        include: {
          project: true,
          asset: true,
          assessments: { orderBy: { createdAt: "desc" } },
          actions: true,
          decisions: true,
          issues: true,
          controls: { include: { control: true } },
        },
      }),
    );
  }
  @Post() @Permit("risk.write") async create(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = riskInput.parse(body);
    const w = req.user.workspaceId;
    found(
      await this.db.project.findFirst({
        where: { id: v.projectId, workspaceId: w },
      }),
    );
    if (v.assetId)
      found(
        await this.db.asset.findFirst({
          where: { id: v.assetId, workspaceId: w },
        }),
      );
    return this.db.$transaction(async (tx) => {
      const risk = await tx.risk.create({
        data: {
          ...v,
          reviewAt: new Date(v.reviewAt),
          workspaceId: w,
          code: `FR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        },
      });
      await audit(tx, w, req.user.name, "Crear", "Risk", risk.id, null, risk);
      return risk;
    });
  }
  @Patch(":id") @Permit("risk.write") async update(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = riskInput
      .partial()
      .extend({ version: z.number().int() })
      .parse(body);
    const w = req.user.workspaceId;
    const before = found(
      await this.db.risk.findFirst({ where: { id, workspaceId: w } }),
    );
    if (v.projectId)
      found(
        await this.db.project.findFirst({
          where: { id: v.projectId, workspaceId: w },
        }),
      );
    if (v.assetId)
      found(
        await this.db.asset.findFirst({
          where: { id: v.assetId, workspaceId: w },
        }),
      );
    return this.db.$transaction(async (tx) => {
      const { version, ...fields } = v;
      const result = await tx.risk.updateMany({
        where: { id, workspaceId: w, version },
        data: {
          ...fields,
          reviewAt: fields.reviewAt ? new Date(fields.reviewAt) : undefined,
          version: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException(
          "El riesgo ha cambiado; recarga antes de guardar",
        );
      const after = await tx.risk.findUnique({ where: { id } });
      await audit(tx, w, req.user.name, "Modificar", "Risk", id, before, after);
      return after;
    });
  }
  @Post(":id/assessments") @Permit("risk.assess") async assess(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        kind: z.enum(["inherent", "residual", "target"]),
        probability: z.number().int().min(1).max(5),
        impact: z.number().int().min(1).max(5),
        justification: text.min(12),
        evidence: text,
        controls: z.array(z.string()).default([]),
      })
      .parse(body);
    const risk = found(
      await this.db.risk.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    const controls = await this.db.control.count({
      where: {
        id: { in: v.controls },
        workspaceId: req.user.workspaceId,
        risks: { some: { riskId: id } },
      },
    });
    if (controls !== v.controls.length)
      throw new BadRequestException(
        "Selecciona controles vinculados al riesgo",
      );
    exposure(v.probability, v.impact);
    return this.db.$transaction(async (tx) => {
      const a = await tx.riskAssessment.create({
        data: { ...v, riskId: risk.id, evaluator: req.user.name },
      });
      await tx.risk.update({
        where: { id },
        data: { version: { increment: 1 } },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Evaluar",
        "Risk",
        id,
        null,
        a,
      );
      return a;
    });
  }
  @Post(":id/transition") @Permit("risk.write") async transition(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({ status: z.string(), justification: text.min(12) })
      .parse(body);
    const w = req.user.workspaceId;
    return this.db.$transaction(async (tx) => {
      const risk = found(
        await tx.risk.findFirst({
          where: { id, workspaceId: w },
          include: {
            assessments: { orderBy: { createdAt: "desc" } },
            actions: true,
          },
        }),
      );
      if (!transitions[risk.status]?.includes(v.status))
        throw new BadRequestException(
          `Transición no permitida desde ${risk.status}`,
        );
      if (v.status === "Materializado")
        throw new BadRequestException(
          "Utiliza Materializar como incidencia para conservar la trazabilidad",
        );
      if (
        v.status === "Aceptado" &&
        !["ADMIN", "RISK_MANAGER", "PMO_MANAGER"].includes(req.user.role)
      )
        throw new BadRequestException(
          "La aceptación requiere un aprobador autorizado",
        );
      if (
        [
          "Evaluado",
          "En tratamiento",
          "En seguimiento",
          "Aceptado",
          "Cerrado",
        ].includes(v.status) &&
        !risk.assessments.some((a) => a.kind === "residual")
      )
        throw new BadRequestException(
          "Registra primero una evaluación residual",
        );
      if (v.status === "Cerrado") {
        if (risk.actions.some((a) => a.status !== "Completada"))
          throw new BadRequestException("Quedan acciones abiertas");
        const latest = risk.assessments.find((a) => a.kind === "residual");
        const decision = await tx.decision.findFirst({
          where: {
            riskId: id,
            type: "Revisión de cierre",
            createdAt: { gte: latest?.createdAt },
          },
        });
        if (!decision)
          throw new BadRequestException(
            "Se requiere una revisión de cierre posterior a la última evaluación residual",
          );
      }
      const after = await tx.risk.update({
        where: { id, version: risk.version },
        data: { status: v.status, version: { increment: 1 } },
      });
      await tx.decision.create({
        data: {
          workspaceId: w,
          riskId: id,
          type: v.status,
          justification: v.justification,
          participants: req.user.name,
          actor: req.user.name,
          nextReview: risk.reviewAt,
        },
      });
      await audit(tx, w, req.user.name, "Transición", "Risk", id, risk, after);
      return after;
    });
  }
  @Post(":id/materialize") @Permit("issue.write") async materialize(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({ confirmedImpact: text.min(12), owner: text, dueAt: date })
      .parse(body);
    return this.db.$transaction(async (tx) => {
      const risk = found(
        await tx.risk.findFirst({
          where: { id, workspaceId: req.user.workspaceId },
        }),
      );
      if (!transitions[risk.status]?.includes("Materializado"))
        throw new BadRequestException(
          "Este estado no permite materializar el riesgo",
        );
      const issue = await tx.issue.create({
        data: {
          ...v,
          dueAt: new Date(v.dueAt),
          workspaceId: req.user.workspaceId,
          riskId: id,
          title: risk.title,
          description: risk.event,
          severity: "Alto",
        },
      });
      await tx.risk.update({
        where: { id, version: risk.version },
        data: { status: "Materializado", version: { increment: 1 } },
      });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Materializar",
        "Risk",
        id,
        risk,
        issue,
      );
      return issue;
    });
  }
}
