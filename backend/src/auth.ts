import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Post,
  Req,
  Res,
  UnauthorizedException,
  ForbiddenException,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { User } from "@prisma/client";
import { Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { z } from "zod";
import { Db } from "./db";
import { permissions, Role } from "./domain";
export interface AuthRequest extends Request {
  user: User;
  sessionId: string;
  csrf: string;
}
export const Permit = (permission: string) =>
  SetMetadata("permission", permission);
export const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function publicUser(user: User) {
  const { passwordHash: _hash, ...safe } = user;
  void _hash;
  return { ...safe, permissions: permissions[user.role as Role] ?? [] };
}
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private db: Db,
    private reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const cookie = req.cookies?.fr_session;
    if (!cookie)
      throw new UnauthorizedException("Inicia sesión para continuar");
    const session = await this.db.session.findUnique({
      where: { id: digest(cookie) },
      include: { user: true },
    });
    if (!session || session.expiresAt < new Date() || !session.user.active)
      throw new UnauthorizedException("La sesión ha caducado");
    req.user = session.user;
    req.sessionId = session.id;
    req.csrf = session.csrf;
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers["x-csrf-token"] !== session.csrf
    )
      throw new ForbiddenException("Solicitud sin protección CSRF");
    const permission = this.reflector.getAllAndOverride<string>("permission", [
      context.getHandler(),
      context.getClass(),
    ]);
    if (
      permission &&
      !(permissions[session.user.role as Role] ?? []).includes(permission)
    )
      throw new ForbiddenException("Tu rol no permite esta operación");
    return true;
  }
}
@Controller("auth")
export class AuthController {
  constructor(private db: Db) {}
  @Post("login") async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = z
      .object({
        email: z.email().max(254),
        password: z.string().min(1).max(128),
      })
      .parse(body);
    const user = await this.db.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    const hash =
      user?.passwordHash ?? (await argon2.hash("timing-only-placeholder"));
    const valid = await argon2.verify(hash, input.password);
    if (!user || !user.active || !valid)
      throw new UnauthorizedException("Correo o contraseña incorrectos");
    const token = randomBytes(32).toString("base64url");
    const csrf = randomBytes(24).toString("base64url");
    await this.db.session.create({
      data: {
        id: digest(token),
        userId: user.id,
        csrf,
        expiresAt: new Date(Date.now() + 8 * 3600000),
      },
    });
    res.cookie("fr_session", token, {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 8 * 3600000,
      path: "/api",
    });
    return { user: publicUser(user), csrf };
  }
  @Get("me") @UseGuards(AuthGuard) me(@Req() req: AuthRequest) {
    return { user: publicUser(req.user), csrf: req.csrf };
  }
  @Post("logout") @UseGuards(AuthGuard) async logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.db.session.delete({ where: { id: req.sessionId } });
    res.clearCookie("fr_session", { path: "/api" });
    return { ok: true };
  }
  @Post("password") @UseGuards(AuthGuard) async password(
    @Req() req: AuthRequest,
    @Body() body: unknown,
  ) {
    const v = z
      .object({
        current: z.string().max(128),
        password: z.string().min(12).max(128),
      })
      .parse(body);
    if (!(await argon2.verify(req.user.passwordHash, v.current)))
      throw new UnauthorizedException("La contraseña actual no es correcta");
    await this.db.$transaction([
      this.db.user.update({
        where: { id: req.user.id },
        data: {
          passwordHash: await argon2.hash(v.password, {
            type: argon2.argon2id,
          }),
        },
      }),
      this.db.session.deleteMany({ where: { userId: req.user.id } }),
    ]);
    return { ok: true };
  }
  @Get("sessions") @UseGuards(AuthGuard) sessions(@Req() req: AuthRequest) {
    return this.db.session.findMany({
      where: { userId: req.user.id, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true },
    });
  }
  @Post("revoke") @UseGuards(AuthGuard) async revoke(@Req() req: AuthRequest) {
    await this.db.session.deleteMany({
      where: { userId: req.user.id, id: { not: req.sessionId } },
    });
    return { ok: true };
  }
}
