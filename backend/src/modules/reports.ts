import { Controller, Get, Query, Req, Res, UseGuards } from "@nestjs/common";
import { Response } from "express";
import { z } from "zod";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { Db } from "../db";
import { AuthGuard, AuthRequest, Permit } from "../auth";
import { safeCell, severity, defaultThresholds, Thresholds } from "../domain";
import { json } from "../common";
@Controller("reports")
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private db: Db) {}
  @Get("export") @Permit("report") async export(
    @Req() req: AuthRequest,
    @Query() query: unknown,
    @Res() res: Response,
  ) {
    const filter = z
      .object({
        format: z.enum(["pdf", "xlsx", "csv"]),
        project: z.string().optional(),
        category: z.string().optional(),
        status: z.string().optional(),
        severity: z.string().optional(),
      })
      .parse(query);
    const workspaceId = req.user.workspaceId;
    const workspace = await this.db.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
    });
    const config = workspace.config as { thresholds?: Thresholds };
    const thresholds = config.thresholds ?? defaultThresholds;
    const all = await this.db.risk.findMany({
      where: {
        workspaceId,
        ...(filter.project ? { projectId: filter.project } : {}),
        ...(filter.category ? { category: filter.category } : {}),
        ...(filter.status ? { status: filter.status } : {}),
      },
      include: {
        project: true,
        assessments: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { code: "asc" },
    });
    const latest = (r: (typeof all)[number], kind: string) =>
      r.assessments.find((a) => a.kind === kind);
    const score = (r: (typeof all)[number], kind: string) => {
      const a = latest(r, kind);
      return a ? a.probability * a.impact : null;
    };
    const risks = all.filter(
      (r) =>
        !filter.severity ||
        (score(r, "residual") !== null &&
          severity(score(r, "residual")!, thresholds) === filter.severity),
    );
    const ids = risks.map((r) => r.id);
    const headers = [
      "Código",
      "Riesgo",
      "Proyecto",
      "Categoría",
      "Responsable",
      "Estado",
      "Probabilidad residual",
      "Impacto residual",
      "Exposición residual",
      "Nivel",
      "Inherente",
      "Objetivo",
      "Próxima revisión",
    ];
    const rows = risks.map((r) => [
      r.code,
      r.title,
      r.project.name,
      r.category,
      r.owner,
      r.status,
      latest(r, "residual")?.probability ?? null,
      latest(r, "residual")?.impact ?? null,
      score(r, "residual"),
      score(r, "residual")
        ? severity(score(r, "residual")!, thresholds)
        : "Sin evaluar",
      score(r, "inherent"),
      score(r, "target"),
      r.reviewAt,
    ]);
    await this.db.report.create({
      data: {
        workspaceId,
        name: "Registro y exposición de riesgos",
        format: filter.format,
        filters: json(filter),
        creator: req.user.name,
      },
    });
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="FlowRisk-riesgos.${filter.format}"`,
    );
    if (filter.format === "csv") {
      res.type("text/csv; charset=utf-8");
      const quote = (v: unknown) =>
        `"${safeCell(v instanceof Date ? v.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric" }) : v).replaceAll('"', '""')}"`;
      res.send(
        "\uFEFF" +
          [headers, ...rows]
            .map((row) => row.map(quote).join(";"))
            .join("\r\n"),
      );
      return;
    }
    if (filter.format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "FlowRisk";
      workbook.created = new Date();
      workbook.calcProperties.fullCalcOnLoad = true;
      const sheet = (
        name: string,
        cols: string[],
        data: (string | number | Date | null)[][],
      ) => {
        const s = workbook.addWorksheet(name, {
          views: [{ state: "frozen", ySplit: 5 }],
          pageSetup: {
            paperSize: 9,
            orientation: "landscape",
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
            printTitlesRow: "5:5",
          },
        });
        s.getCell("B2").value = name;
        s.getCell("B2").font = {
          name: "Arial",
          size: 14,
          bold: true,
          color: { argb: "FF20242C" },
        };
        s.getRow(2).height = 24;
        s.getCell("B3").value =
          "FlowRisk · Datos sintéticos de demostración · " +
          new Date().toLocaleDateString("es-ES", {
            timeZone: "Europe/Madrid",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          });
        s.getCell("B3").font = {
          name: "Arial",
          size: 10,
          color: { argb: "FF606774" },
        };
        s.getColumn(1).width = 3;
        s.addTable({
          name: "T" + name.replace(/[^a-zA-Z]/g, ""),
          ref: "B5",
          headerRow: true,
          style: { theme: "TableStyleMedium1", showRowStripes: true },
          columns: cols.map((name) => ({ name, filterButton: true })),
          rows: data.map((row) =>
            row.map((v) => (typeof v === "string" ? safeCell(v) : v)),
          ),
        });
        const widths: Record<string, number> = {
          Código: 17,
          Riesgo: name === "Registro de riesgos" ? 54 : 17,
          Proyecto: 30,
          Categoría: 28,
          Responsable: 28,
          Estado: 22,
          "Probabilidad residual": 22,
          "Impacto residual": 20,
          "Exposición residual": 22,
          Nivel: 16,
          Inherente: 15,
          Objetivo: 15,
          "Próxima revisión": 24,
          Tipo: 18,
          Probabilidad: 18,
          Impacto: 16,
          Exposición: 18,
          Justificación: 60,
          Evidencia: 60,
          Evaluador: 28,
          Fecha: 22,
          Control: 54,
          Resultado: 28,
          Acción: 54,
          Estrategia: 18,
          Vencimiento: 22,
          "Coste EUR": 20,
          Aprobador: 28,
          Origen: 40,
          Destino: 40,
          Criticidad: 18,
          Incidencia: 54,
          "Impacto confirmado": 60,
          Severidad: 18,
          Apertura: 22,
          Cierre: 22,
          Indicador: 32,
          Valor: 90,
        };
        s.columns.forEach((column, i) => {
          if (i > 0) column.width = widths[cols[i - 1]] ?? 25;
        });
        s.eachRow((row, n) => {
          if (n >= 5) {
            let height = 28;
            row.eachCell((cell, col) => {
              const width = s.getColumn(col).width ?? 25;
              const value =
                cell.value instanceof Date
                  ? "00/00/0000"
                  : String(cell.value ?? "");
              const lines = value
                .split("\n")
                .reduce(
                  (n, line) =>
                    n +
                    Math.max(
                      1,
                      Math.ceil(line.length / Math.max(5, width - 3)),
                    ),
                  0,
                );
              height = Math.max(height, lines * 13 + 8);
            });
            row.height = Math.min(409, height);
            row.eachCell((cell) => {
              cell.font = {
                name: "Arial",
                size: 10,
                color: { argb: "FF20242C" },
              };
              cell.alignment = { vertical: "middle", wrapText: true };
              if (cell.value instanceof Date) cell.numFmt = "dd/mm/yyyy";
            });
          }
        });
        s.getRow(5).eachCell((c) => {
          c.font = {
            name: "Arial",
            size: 10,
            bold: true,
            color: { argb: "FFFFFFFF" },
          };
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF292D36" },
          };
        });
        return s;
      };
      const summary = sheet(
        "Resumen ejecutivo",
        ["Indicador", "Valor"],
        [
          ["Riesgos exportados", risks.length],
          [
            "Críticos",
            risks.filter((r) => (score(r, "residual") ?? 0) > thresholds.high)
              .length,
          ],
          ["Fuente", "Base de datos del espacio autorizado"],
          [
            "Metodología",
            "Probabilidad (1–5) × Impacto (1–5). Escala ordinal.",
          ],
          [
            "Filtros",
            Object.entries(filter)
              .filter(([k]) => k !== "format")
              .map(([k, v]) => `${k}: ${v}`)
              .join("; ") || "Sin filtros",
          ],
        ],
      );
      summary.getColumn(3).width = 90;
      const lastRiskRow = Math.max(6, rows.length + 5);
      summary.getCell("C6").value = {
        formula: `COUNTA('Registro de riesgos'!B6:B${lastRiskRow})`,
        result: risks.length,
      };
      summary.getCell("C7").value = {
        formula: `COUNTIF('Registro de riesgos'!J6:J${lastRiskRow},">${thresholds.high}")`,
        result: risks.filter(
          (r) => (score(r, "residual") ?? 0) > thresholds.high,
        ).length,
      };
      const register = sheet("Registro de riesgos", headers, rows);
      rows.forEach((r, i) => {
        if (r[6] !== null && r[7] !== null)
          register.getCell(i + 6, 10).value = {
            formula: `H${i + 6}*I${i + 6}`,
            result: Number(r[8]),
          };
      });
      register.addConditionalFormatting({
        ref: `J6:J${Math.max(6, rows.length + 5)}`,
        rules: [
          {
            type: "colorScale",
            cfvo: [{ type: "min" }, { type: "max" }],
            color: [{ argb: "FFE7E3EF" }, { argb: "FFFF982F" }],
            priority: 1,
          },
        ],
      });
      sheet(
        "Evaluaciones",
        [
          "Riesgo",
          "Tipo",
          "Probabilidad",
          "Impacto",
          "Exposición",
          "Justificación",
          "Evidencia",
          "Evaluador",
          "Fecha",
        ],
        risks.flatMap((r) =>
          r.assessments.map((a) => [
            r.code,
            (
              {
                inherent: "Inherente",
                residual: "Residual",
                target: "Objetivo",
              } as Record<string, string>
            )[a.kind] ?? a.kind,
            a.probability,
            a.impact,
            a.probability * a.impact,
            a.justification,
            a.evidence,
            a.evaluator,
            a.createdAt,
          ]),
        ),
      );
      const controls = await this.db.control.findMany({
        where: { workspaceId, risks: { some: { riskId: { in: ids } } } },
        include: { assessments: { orderBy: { createdAt: "desc" }, take: 1 } },
      });
      sheet(
        "Controles",
        [
          "Código",
          "Control",
          "Tipo",
          "Responsable",
          "Estado",
          "Resultado",
          "Próxima revisión",
        ],
        controls.map((c) => [
          c.code,
          c.name,
          c.type,
          c.owner,
          c.status,
          c.assessments[0]?.result ?? "No evaluado",
          c.reviewAt,
        ]),
      );
      const actions = await this.db.responseAction.findMany({
        where: { workspaceId, riskId: { in: ids } },
        include: { risk: true },
      });
      sheet(
        "Acciones",
        [
          "Riesgo",
          "Acción",
          "Responsable",
          "Estrategia",
          "Estado",
          "Vencimiento",
          "Coste EUR",
          "Aprobador",
        ],
        actions.map((a) => [
          a.risk.code,
          a.title,
          a.owner,
          a.strategy,
          a.status,
          a.dueAt,
          a.cost?.toNumber() ?? null,
          a.approvedBy ?? "Pendiente",
        ]),
      );
      const edges = await this.db.dependency.findMany({
        where: { workspaceId },
        include: { source: true, target: true },
      });
      sheet(
        "Dependencias",
        ["Origen", "Destino", "Tipo", "Criticidad", "Responsable", "Estado"],
        edges.map((e) => [
          e.source.name,
          e.target.name,
          e.type,
          e.criticality,
          e.owner,
          e.status,
        ]),
      );
      const issues = await this.db.issue.findMany({
        where: { workspaceId, riskId: { in: ids } },
        include: { risk: true },
      });
      sheet(
        "Incidencias",
        [
          "Riesgo",
          "Incidencia",
          "Impacto confirmado",
          "Severidad",
          "Responsable",
          "Estado",
          "Apertura",
          "Cierre",
        ],
        issues.map((i) => [
          i.risk.code,
          i.title,
          i.confirmedImpact,
          i.severity,
          i.owner,
          i.status,
          i.createdAt,
          i.closedAt,
        ]),
      );
      res.type(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      await workbook.xlsx.write(res);
      res.end();
      return;
    }
    res.type("application/pdf");
    const doc = new PDFDocument({
      size: "A4",
      margin: 44,
      bufferPages: true,
      info: { Title: "FlowRisk · Informe de riesgos", Author: "FlowRisk" },
    });
    doc.pipe(res);
    const header = (title: string) => {
      doc
        .save()
        .fillColor("#20242C")
        .fontSize(23)
        .font("Helvetica-Bold")
        .text("FlowRisk", 44, 40);
      doc.save().translate(465, 34).scale(0.7);
      const green = doc
        .linearGradient(0, 0, 74, 0)
        .stop(0, "#81768f")
        .stop(0.52, "#6c7d61")
        .stop(1, "#b8ef45");
      const orange = doc
        .linearGradient(0, 0, 74, 0)
        .stop(0, "#82798e")
        .stop(0.52, "#a98155")
        .stop(1, "#ff982f");
      doc
        .path("M5 31 22 8Q27 2 38 2H71L60 17Q56 22 46 22H23L16 31Z")
        .fill(green);
      doc
        .path("M2 62 20 38Q24 32 34 32H60L50 46Q46 51 39 51H22L14 62Z")
        .fill(orange);
      doc.restore();
      doc.restore();
      doc.fillColor("#20242C").fontSize(18).text(title, 44, 96, { width: 500 });
      doc
        .font("Helvetica")
        .fillColor("#606774")
        .fontSize(10)
        .text(
          "Datos sintéticos de demostración · " +
            new Date().toLocaleDateString("es-ES", {
              timeZone: "Europe/Madrid",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            }),
          44,
          125,
        );
      doc.moveTo(44, 150).lineTo(551, 150).strokeColor("#DDE1E7").stroke();
    };
    header("Exposición y prioridades de riesgo");
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#20242C")
      .text(workspace.name, 44, 174);
    doc
      .font("Helvetica")
      .fontSize(10)
      .text(
        "Alcance: " +
          (Object.entries(filter)
            .filter(([k]) => k !== "format")
            .map(([k, v]) => `${k}: ${v}`)
            .join(" · ") || "Todos los riesgos del espacio autorizado"),
        44,
        197,
        { width: 500 },
      );
    let y = 240;
    const values = [
      ["Riesgos incluidos", risks.length],
      [
        "Críticos",
        risks.filter((r) => (score(r, "residual") ?? 0) > thresholds.high)
          .length,
      ],
      [
        "Sin evaluación residual",
        risks.filter((r) => score(r, "residual") === null).length,
      ],
    ];
    values.forEach(([label, value], i) => {
      const x = 44 + i * 170;
      doc.roundedRect(x, y, 158, 76, 5).fill("#F0F1F3");
      doc
        .fillColor("#606774")
        .fontSize(10)
        .text(String(label), x + 12, y + 13);
      doc
        .fillColor("#20242C")
        .fontSize(25)
        .text(String(value), x + 12, y + 33);
    });
    y += 110;
    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .text("Distribución de exposición residual", 44, y);
    y += 30;
    for (const [level, color] of [
      ["Bajo", "#737B89"],
      ["Moderado", "#9B94B2"],
      ["Alto", "#719B45"],
      ["Crítico", "#FF982F"],
    ]) {
      const n = risks.filter(
        (r) =>
          score(r, "residual") &&
          severity(score(r, "residual")!, thresholds) === level,
      ).length;
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#20242C")
        .text(`${level} · ${n}`, 44, y);
      doc
        .roundedRect(
          165,
          y,
          Math.max(2, (340 * n) / Math.max(1, risks.length)),
          12,
          3,
        )
        .fill(color);
      y += 30;
    }
    doc
      .fillColor("#20242C")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text("Criterios y procedencia", 44, y + 20);
    doc
      .font("Helvetica")
      .fontSize(10)
      .text(
        `Exposición = probabilidad × impacto. Escala ordinal de priorización; no representa una probabilidad ni una pérdida económica. Bajo: 1–${thresholds.low}; moderado: ${thresholds.low + 1}–${thresholds.moderate}; alto: ${thresholds.moderate + 1}–${thresholds.high}; crítico: ${thresholds.high + 1}–25.\n\nFuente: registros y evaluaciones persistidos del espacio autorizado. La evaluación residual se obtiene de la última revisión disponible por riesgo.`,
        44,
        y + 45,
        { width: 500, lineGap: 4 },
      );
    const sorted = [...risks].sort(
      (a, b) => (score(b, "residual") ?? 0) - (score(a, "residual") ?? 0),
    );
    for (let start = 0; start < sorted.length; start += 10) {
      doc.addPage();
      header(
        start === 0
          ? "Registro de riesgos · prioridades"
          : "Registro de riesgos · continuación",
      );
      doc
        .fontSize(9)
        .fillColor("#606774")
        .text("Código / riesgo", 44, 173)
        .text("Estado", 336, 173)
        .text("Residual", 465, 173);
      let rowY = 198;
      for (const r of sorted.slice(start, start + 10)) {
        doc.font("Helvetica").fontSize(9);
        const rowHeight = Math.max(
          56,
          doc.heightOfString(r.title, { width: 216 }) +
            doc.heightOfString(r.owner, { width: 216 }) +
            18,
        );
        if (rowY + rowHeight > 770) {
          doc.addPage();
          header("Registro de riesgos · continuación");
          doc
            .fontSize(9)
            .fillColor("#606774")
            .text("Código / riesgo", 44, 173)
            .text("Estado", 336, 173)
            .text("Residual", 465, 173);
          rowY = 198;
        }
        doc
          .fillColor("#20242C")
          .font("Helvetica-Bold")
          .fontSize(9)
          .text(r.code, 44, rowY);
        doc.font("Helvetica").text(r.title, 105, rowY, { width: 216 });
        doc
          .fontSize(8)
          .fillColor("#606774")
          .text(r.owner, 105, rowY + rowHeight - 22, { width: 216 });
        doc.fontSize(9).text(r.status, 336, rowY, { width: 112 });
        doc
          .fillColor("#20242C")
          .font("Helvetica-Bold")
          .text(`${score(r, "residual") ?? "—"} / 25`, 465, rowY, {
            width: 80,
          });
        doc
          .font("Helvetica")
          .fontSize(8)
          .text(
            score(r, "residual")
              ? severity(score(r, "residual")!, thresholds)
              : "Sin evaluar",
            465,
            rowY + 17,
          );
        doc
          .moveTo(44, rowY + rowHeight - 5)
          .lineTo(551, rowY + rowHeight - 5)
          .strokeColor("#DDE1E7")
          .stroke();
        rowY += rowHeight;
      }
    }
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#606774")
        .text(`FlowRisk · Uso interno · ${i + 1} / ${range.count}`, 44, 784, {
          width: 507,
          align: "right",
          lineBreak: false,
        });
    }
    doc.end();
  }
}
