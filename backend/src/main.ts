import "reflect-metadata";
import { Module, Controller, Get } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { json as expressJson } from "express";
import { Db } from "./db";
import { Errors } from "./common";
import { enrichOpenApi } from "./openapi";
import {
  InfrastructureModule,
  AuthModule,
  RisksModule,
  WorkspaceModule,
  AnalysisModule,
  ReportingModule,
} from "./modules";
@Controller("health")
class HealthController {
  constructor(private db: Db) {}
  @Get() async health() {
    await this.db.$queryRaw`SELECT 1`;
    return { status: "ok", version: "0.1.0", environment: "local" };
  }
}
@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    RisksModule,
    WorkspaceModule,
    AnalysisModule,
    ReportingModule,
  ],
  controllers: [HealthController],
})
class AppModule {}
async function main() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix("api");
  app.use(helmet());
  app.use(expressJson({ limit: "600kb" }));
  app.use(cookieParser());
  app.use(
    (
      req: import("express").Request,
      res: import("express").Response,
      next: import("express").NextFunction,
    ) => {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        const origin = req.headers.origin;
        const allowed = process.env.APP_ORIGIN ?? "http://localhost:5193";
        if (
          origin &&
          origin !== allowed &&
          origin !== allowed.replace("localhost", "127.0.0.1")
        ) {
          res.status(403).json({ message: "Origen no autorizado" });
          return;
        }
      }
      next();
    },
  );
  app.use(
    "/api/auth/login",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 10,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { message: "Demasiados intentos. Espera 15 minutos." },
    }),
  );
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 300,
      message: {
        message:
          "Demasiadas solicitudes. Espera un minuto antes de reintentar.",
      },
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.useGlobalFilters(new Errors());
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("FlowRisk API")
      .setDescription(
        "Sesión HttpOnly, CSRF y permisos por espacio de trabajo. Escala ordinal 1–25.",
      )
      .setVersion("0.1.0")
      .addCookieAuth("fr_session")
      .build(),
  );
  enrichOpenApi(document);
  SwaggerModule.setup("api/docs", app, document);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 8093), "0.0.0.0");
}
void main();
