import { Global, Module } from "@nestjs/common";
import { Db } from "./db";
import { AuthGuard, AuthController } from "./auth";
import { RisksController } from "./modules/risks";
import { WorkspaceController } from "./modules/workspace";
import { AnalysisController } from "./modules/analysis";
import { ReportsController } from "./modules/reports";
import { ImportsController } from "./modules/imports";
@Global()
@Module({ providers: [Db, AuthGuard], exports: [Db, AuthGuard] })
export class InfrastructureModule {}
@Module({ controllers: [AuthController] })
export class AuthModule {}
@Module({ controllers: [RisksController] })
export class RisksModule {}
@Module({ controllers: [WorkspaceController] })
export class WorkspaceModule {}
@Module({ controllers: [AnalysisController] })
export class AnalysisModule {}
@Module({ controllers: [ReportsController, ImportsController] })
export class ReportingModule {}
