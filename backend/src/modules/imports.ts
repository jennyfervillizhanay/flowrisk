import {
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { z } from "zod";
import ExcelJS from "exceljs";
import { inflateRawSync } from "node:zlib";
import { Db } from "../db";
import { AuthGuard, AuthRequest, Permit } from "../auth";
import { audit, found } from "../common";
export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const separator = text.split("\n")[0].includes(";") ? ";" : ",";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === separator && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new BadRequestException("CSV con comillas sin cerrar");
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  return rows;
}
export function validateArchive(buffer: Buffer) {
  // Inspect central-directory sizes before allowing decompression; ZIP64 is not accepted.
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > buffer.length)
    throw new BadRequestException("Archivo XLSX incompleto");
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  let total = 0;
  if (count > 200 || count === 0)
    throw new BadRequestException("XLSX con demasiadas entradas");
  for (let i = 0; i < count; i++) {
    if (
      offset + 46 > buffer.length ||
      buffer.readUInt32LE(offset) !== 0x02014b50
    )
      throw new BadRequestException("Estructura XLSX no válida");
    const size = buffer.readUInt32LE(offset + 24);
    total += size;
    if (size > 5000000 || total > 10000000)
      throw new BadRequestException(
        "El contenido descomprimido supera el límite de seguridad",
      );
    const local = buffer.readUInt32LE(offset + 42);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const method = buffer.readUInt16LE(offset + 10);
    if (
      local + 30 > buffer.length ||
      buffer.readUInt32LE(local) !== 0x04034b50 ||
      buffer.readUInt16LE(offset + 8) & 1
    )
      throw new BadRequestException("Entrada ZIP no válida");
    const start =
      local +
      30 +
      buffer.readUInt16LE(local + 26) +
      buffer.readUInt16LE(local + 28);
    if (start + compressedSize > buffer.length || ![0, 8].includes(method))
      throw new BadRequestException("Compresión XLSX no admitida");
    try {
      const packed = buffer.subarray(start, start + compressedSize);
      const decoded =
        method === 0
          ? packed
          : inflateRawSync(packed, { maxOutputLength: 5000000 });
      if (decoded.length !== size) throw new Error("size");
    } catch {
      throw new BadRequestException(
        "Contenido ZIP inconsistente o demasiado grande",
      );
    }
    offset +=
      46 +
      buffer.readUInt16LE(offset + 28) +
      buffer.readUInt16LE(offset + 30) +
      buffer.readUInt16LE(offset + 32);
  }
}
const text = z.string().trim().min(3).max(2000);
const imported = z.object({
  title: text.max(200),
  cause: text,
  event: text,
  consequence: text,
  category: text.max(100),
  owner: text.max(100),
});
@Controller("imports")
@UseGuards(AuthGuard)
export class ImportsController {
  constructor(private db: Db) {}
  @Post("preview") @Permit("risk.write") async preview(@Body() body: unknown) {
    const v = z
      .object({
        format: z.enum(["csv", "xlsx"]),
        content: z.string().max(400000),
      })
      .parse(body);
    const buffer = Buffer.from(v.content, "base64");
    if (buffer.length > 300000)
      throw new BadRequestException("Tamaño máximo 300 KB");
    let rows: string[][] = [];
    if (v.format === "csv")
      rows = parseCsv(buffer.toString("utf8").replace(/^\uFEFF/, ""));
    else {
      if (buffer[0] !== 80 || buffer[1] !== 75)
        throw new BadRequestException("El archivo no es XLSX");
      validateArchive(buffer);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(
        buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
      );
      const sheet = workbook.worksheets[0];
      if (!sheet || sheet.rowCount > 101 || sheet.columnCount > 30)
        throw new BadRequestException("Máximo 100 filas y 30 columnas");
      sheet.eachRow((row) => {
        const values: string[] = [];
        row.eachCell({ includeEmpty: true }, (cell, col) => {
          values[col - 1] = cell.text.slice(0, 2000);
        });
        rows.push(values);
      });
    }
    if (rows.length < 2 || rows.length > 101 || rows.some((r) => r.length > 30))
      throw new BadRequestException(
        "Incluye cabecera y entre 1 y 100 registros, con hasta 30 columnas",
      );
    return { headers: rows[0], rows: rows.slice(1) };
  }
  @Post("confirm") @Permit("risk.write") async confirm(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        projectId: z.string(),
        reviewAt: z.iso.datetime(),
        rows: z.array(imported).min(1).max(100),
      })
      .parse(body);
    const w = req.user.workspaceId;
    found(
      await this.db.project.findFirst({
        where: { id: v.projectId, workspaceId: w },
      }),
    );
    const existing = await this.db.risk.findMany({
      where: { workspaceId: w, projectId: v.projectId },
      select: { title: true },
    });
    const seen = new Set(existing.map((r) => r.title.toLowerCase()));
    const rows = v.rows.filter((r) => {
      const key = r.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return this.db.$transaction(async (tx) => {
      for (const r of rows) {
        const risk = await tx.risk.create({
          data: {
            ...r,
            workspaceId: w,
            projectId: v.projectId,
            reviewAt: new Date(v.reviewAt),
            code: `FR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          },
        });
        await audit(
          tx,
          w,
          req.user.name,
          "Importar",
          "Risk",
          risk.id,
          null,
          risk,
        );
      }
      return { created: rows.length, duplicates: v.rows.length - rows.length };
    });
  }
}
