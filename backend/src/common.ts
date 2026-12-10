import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  NotFoundException,
} from "@nestjs/common";
import { Response } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
@Catch()
export class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof ZodError) {
      res.status(400).json({
        message: error.issues
          .map(
            (i) =>
              `${i.path.join(".")}: ${i.code === "too_small" ? "Valor demasiado corto o inferior al mínimo" : i.code === "too_big" ? "Valor demasiado largo o superior al máximo" : i.code === "invalid_type" ? "Tipo de valor no válido" : i.code === "invalid_format" ? "Formato no válido" : i.code === "invalid_value" ? "Selecciona un valor permitido" : i.message}`,
          )
          .join("; "),
      });
      return;
    }
    if (error instanceof HttpException) {
      res.status(error.getStatus()).json({ message: error.message });
      return;
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      res.status(error.code === "P2002" ? 409 : 400).json({
        message:
          error.code === "P2002"
            ? "Ya existe un registro con esos datos"
            : "La operación no cumple la integridad de los datos",
      });
      return;
    }
    console.error(error instanceof Error ? error.message : "Error interno");
    res.status(500).json({ message: "No se ha podido completar la operación" });
  }
}
export function found<T>(v: T | null): T {
  if (!v)
    throw new NotFoundException(
      "Registro no encontrado en este espacio de trabajo",
    );
  return v;
}
export function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
export async function audit(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  actor: string,
  action: string,
  entity: string,
  entityId: string,
  before: unknown,
  after: unknown,
) {
  await tx.auditEvent.create({
    data: {
      workspaceId,
      actor,
      action,
      entity,
      entityId,
      ...(before ? { before: json(before) } : {}),
      ...(after ? { after: json(after) } : {}),
    },
  });
}
