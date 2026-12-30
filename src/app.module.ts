import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { AppConfigModule } from './app.config.module';
import { HealthModule } from './modules/health/health.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { SharedModule } from './modules/shared/shared.module';
import { PostgreSQLModule } from './modules/postgresql/postgresql.module';
import { OracleModule } from './modules/oracle/oracle.module';
import { MysqlModule } from './modules/mysql/mysql.module';
import { McpModule } from './modules/mcp/mcp.module';

@Module({
  imports: [
    AppConfigModule,
    HealthModule,
    SharedModule,
    MetricsModule,
    PostgreSQLModule,
    OracleModule,
    MysqlModule,
    McpModule,
  ],
})
export class AppModule implements OnModuleInit {
  onModuleInit() {
    Logger.log('AppModule initialized');
  }
}
