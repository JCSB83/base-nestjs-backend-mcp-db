import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PostgreSQLMetadataPort } from './application/ports/postgresql-metadata.port';
import { PostgreSQLQueryPort } from './application/ports/postgresql-query.port';
import { DescribeTableUseCase } from './application/use-cases/describe-table.use-case';
import { ExecuteQueryUseCase } from './application/use-cases/execute-query.use-case';
import { ListSchemasUseCase } from './application/use-cases/list-schemas.use-case';
import { ListTablesUseCase } from './application/use-cases/list-tables.use-case';
import { PostgreSQLMetadataAdapter } from './infrastructure/adapters/postgresql-metadata.adapter';
import { PostgreSQLQueryAdapter } from './infrastructure/adapters/postgresql-query.adapter';
import { PostgreSQLConfig } from './postgresql.config';
import { PostgreSQLService } from './infrastructure/database/postgresql.service';
import { PostgreSQLPoolMetricsCollectorAdapter } from './infrastructure/adapters/postgresql-pool-metrics-collector.adapter';
import { PostgreSQLDescribeTableTool } from './presentation/mcp/tools/postgresql-describe-table.tool';
import { PostgreSQLExecuteQueryTool } from './presentation/mcp/tools/postgresql-execute-query.tool';
import { PostgreSQLListConnectionsTool } from './presentation/mcp/tools/postgresql-list-connections.tool';
import { PostgreSQLListSchemasTool } from './presentation/mcp/tools/postgresql-list-schemas.tool';
import { PostgreSQLListTablesTool } from './presentation/mcp/tools/postgresql-list-tables.tool';
import { PostgresqlSqlValidatorPort } from './application/ports/postgresql-sql-validator.port';
import { PostgresqlSqlValidatorAdapter } from './infrastructure/adapters/postgresql-sql-validator.adapter';
import { ListConnectionsUseCase } from './application/use-cases/list-connections.use-case';

@Module({
    imports: [
        ConfigModule,
    ],
    providers: [
        PostgreSQLConfig,
        PostgreSQLService,
        PostgreSQLPoolMetricsCollectorAdapter,
        {
            provide: PostgreSQLMetadataPort,
            useClass: PostgreSQLMetadataAdapter,
        },
        {
            provide: PostgreSQLQueryPort,
            useClass: PostgreSQLQueryAdapter,
        },
        {
            provide: PostgresqlSqlValidatorPort,
            useClass: PostgresqlSqlValidatorAdapter,
        },
        {
            inject: [PostgreSQLMetadataPort],
            provide: DescribeTableUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new DescribeTableUseCase(port),
        },
        {
            inject: [PostgresqlSqlValidatorPort, PostgreSQLQueryPort],
            provide: ExecuteQueryUseCase,
            useFactory: (validator: PostgresqlSqlValidatorPort, port: PostgreSQLQueryPort) => new ExecuteQueryUseCase(validator, port),
        },
        {
            inject: [PostgreSQLMetadataPort],
            provide: ListConnectionsUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new ListConnectionsUseCase(port),
        },                         
        {
            inject: [PostgreSQLMetadataPort],
            provide: ListSchemasUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new ListSchemasUseCase(port),
        },
        {
            inject: [PostgreSQLMetadataPort],
            provide: ListTablesUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new ListTablesUseCase(port),
        }, 
        PostgreSQLDescribeTableTool,
        PostgreSQLExecuteQueryTool,
        PostgreSQLListConnectionsTool,
        PostgreSQLListSchemasTool,
        PostgreSQLListTablesTool,
    ],
})
export class PostgreSQLModule implements OnModuleInit {
    onModuleInit() {
        Logger.log('PostgreSQLModule initialized');
    }
}