import { Module } from '@nestjs/common';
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
import { PostgreSQLDescribeTableTool } from './presentation/mcp/tools/posgresql-describe-table.tool';
import { PostgreSQLExecuteQueryTool } from './presentation/mcp/tools/postgresql-execute-query.tool';
import { PostgreSQLListSchemasTool } from './presentation/mcp/tools/postgresql-list-schemas.tool';
import { PostgreSQLListTablesTool } from './presentation/mcp/tools/postgresql-list-tables.tool';

@Module({
    imports: [
        ConfigModule,
    ],
    providers: [
        PostgreSQLConfig,
        PostgreSQLService, {
            provide: PostgreSQLMetadataPort,
            useClass: PostgreSQLMetadataAdapter,
        }, {
            provide: PostgreSQLQueryPort,
            useClass: PostgreSQLQueryAdapter,
        }, {
            inject: [PostgreSQLMetadataPort],
            provide: ListSchemasUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new ListSchemasUseCase(port),
        }, {
            inject: [PostgreSQLMetadataPort],
            provide: ListTablesUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new ListTablesUseCase(port),
        }, {
            inject: [PostgreSQLMetadataPort],
            provide: DescribeTableUseCase,
            useFactory: (port: PostgreSQLMetadataPort) => new DescribeTableUseCase(port),
        }, {
            inject: [PostgreSQLQueryPort],
            provide: ExecuteQueryUseCase,
            useFactory: (port: PostgreSQLQueryPort) => new ExecuteQueryUseCase(port),
        },
        PostgreSQLDescribeTableTool,
        PostgreSQLExecuteQueryTool,
        PostgreSQLListSchemasTool,
        PostgreSQLListTablesTool,
    ],
})
export class PostgreSQLModule {}