import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Req,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { z } from "zod";
import { Db } from "../db";
import { AuthGuard, AuthRequest, Permit } from "../auth";
import { audit, found, json } from "../common";
import { cycles, propagate } from "../domain";
@Controller()
@UseGuards(AuthGuard)
export class AnalysisController {
  constructor(private db: Db) {}
  @Get("dependencies/:id/analysis") async analysis(
    @Req() req: AuthRequest,
    @Param("id") id: string,
  ) {
    const w = req.user.workspaceId;
    found(await this.db.asset.findFirst({ where: { id, workspaceId: w } }));
    const [nodes, edges] = await Promise.all([
      this.db.asset.findMany({ where: { workspaceId: w } }),
      this.db.dependency.findMany({
        where: { workspaceId: w, status: "Activa" },
      }),
    ]);
    return {
      affected: propagate(id, edges),
      cycles: cycles(
        nodes.map((n) => n.id),
        edges,
      ),
      assumption:
        "A → B: B depende de A. Se muestran caminos potenciales de propagación, no impactos inevitables.",
    };
  }
  @Post("dependencies") @Permit("dependency.write") async create(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        sourceId: z.string(),
        targetId: z.string(),
        type: z.enum([
          "Técnica",
          "Operativa",
          "Temporal",
          "Contractual",
          "Financiera",
          "De recursos",
        ]),
        description: z.string().min(12).max(2000),
        criticality: z.number().int().min(1).max(5),
        owner: z.string().min(3).max(100),
      })
      .parse(body);
    if (v.sourceId === v.targetId)
      throw new BadRequestException(
        "Un elemento no puede depender de sí mismo",
      );
    const w = req.user.workspaceId;
    if (
      (await this.db.asset.count({
        where: { id: { in: [v.sourceId, v.targetId] }, workspaceId: w },
      })) !== 2
    )
      throw new BadRequestException(
        "Los elementos deben pertenecer a este espacio",
      );
    const edges = await this.db.dependency.findMany({
      where: { workspaceId: w, type: "Temporal", status: "Activa" },
    });
    if (
      v.type === "Temporal" &&
      cycles([v.sourceId, v.targetId], [...edges, v]).length
    )
      throw new BadRequestException(
        "Una dependencia temporal no puede crear un ciclo de planificación",
      );
    return this.db.$transaction(async (tx) => {
      const edge = await tx.dependency.create({
        data: { ...v, workspaceId: w },
      });
      await audit(
        tx,
        w,
        req.user.name,
        "Crear",
        "Dependency",
        edge.id,
        null,
        edge,
      );
      return edge;
    });
  }
  @Patch("dependencies/:id") @Permit("dependency.write") async edge(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        description: z.string().min(12).max(2000),
        criticality: z.number().int().min(1).max(5),
        status: z.enum(["Activa", "Inactiva"]),
      })
      .parse(body);
    const before = found(
      await this.db.dependency.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.$transaction(async (tx) => {
      const after = await tx.dependency.update({ where: { id }, data: v });
      await audit(
        tx,
        req.user.workspaceId,
        req.user.name,
        "Modificar",
        "Dependency",
        id,
        before,
        after,
      );
      return after;
    });
  }
  @Patch("assets/:id/position") @Permit("dependency.write") async position(
    @Req() req: AuthRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        x: z.number().finite().min(-100000).max(100000),
        y: z.number().finite().min(-100000).max(100000),
      })
      .parse(body);
    found(
      await this.db.asset.findFirst({
        where: { id, workspaceId: req.user.workspaceId },
      }),
    );
    return this.db.asset.update({ where: { id }, data: v });
  }
  @Post("scenarios") @Permit("scenario.write") async scenario(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        name: z.string().min(3).max(200),
        hypothesis: z.string().min(12).max(2000),
        assetId: z.string(),
        probability: z.number().int().min(1).max(5),
        impact: z.number().int().min(1).max(5),
      })
      .parse(body);
    const w = req.user.workspaceId;
    found(
      await this.db.asset.findFirst({
        where: { id: v.assetId, workspaceId: w },
      }),
    );
    const [edges, risks] = await Promise.all([
      this.db.dependency.findMany({
        where: { workspaceId: w, status: "Activa" },
      }),
      this.db.risk.findMany({
        where: { workspaceId: w },
        include: {
          assessments: {
            where: { kind: "residual" },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      }),
    ]);
    const affected = propagate(v.assetId, edges);
    const ids = new Set([v.assetId, ...affected.map((a) => a.id)]);
    const result = {
      affected,
      risks: risks
        .filter((r) => r.assetId && ids.has(r.assetId))
        .map((r) => ({
          id: r.id,
          code: r.code,
          title: r.title,
          base: r.assessments[0]
            ? r.assessments[0].probability * r.assessments[0].impact
            : null,
          alternative: v.probability * v.impact,
        })),
      limitations:
        "Escenario determinista: se aplica la misma evaluación hipotética a los riesgos vinculados a los nodos alcanzables. No estima probabilidades reales, pérdidas económicas ni modifica el registro operativo.",
    };
    return this.db.$transaction(async (tx) => {
      const s = await tx.scenario.create({
        data: {
          ...v,
          workspaceId: w,
          creator: req.user.name,
          result: json(result),
        },
      });
      await audit(tx, w, req.user.name, "Simular", "Scenario", s.id, null, s);
      return s;
    });
  }
}
