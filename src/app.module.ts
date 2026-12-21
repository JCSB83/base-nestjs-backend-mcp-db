import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { AppConfigModule } from './app.config.module';
import { HealthModule } from './modules/health/health.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { SharedModule } from './modules/shared/shared.module';
import { PostgreSQLModule } from './modules/postgresql/postgresql.module';
import { McpModule } from './modules/mcp/mcp.module';
import { OracleModule } from './modules/oracle/oracle.module';

@Module({
  imports: [
    AppConfigModule,
    HealthModule,
    SharedModule,
    MetricsModule,
    PostgreSQLModule,
    OracleModule,
    McpModule,
  ],
})
export class AppModule implements OnModuleInit {
  onModuleInit() {
    Logger.log('AppModule initialized');
  }
}
