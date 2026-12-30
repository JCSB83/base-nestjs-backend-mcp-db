import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MysqlMetadataPort } from './application/ports/mysql-metadata.port';
import { MysqlQueryPort } from './application/ports/mysql-query.port';
import { DescribeTableUseCase } from './application/use-cases/describe-table.use-case';
import { ExecuteQueryUseCase } from './application/use-cases/execute-query.use-case';
import { ListSchemasUseCase } from './application/use-cases/list-schemas.use-case';
import { ListTablesUseCase } from './application/use-cases/list-tables.use-case';
import { MysqlMetadataAdapter } from './infrastructure/adapters/mysql-metadata.adapter';
import { MysqlQueryAdapter } from './infrastructure/adapters/mysql-query.adapter';
import { MysqlConfig } from './mysql.config';
import { MysqlService } from './infrastructure/database/mysql.service';
import { MysqlPoolMetricsCollectorAdapter } from './infrastructure/adapters/mysql-pool-metrics-collector.adapter';
import { MysqlDescribeTableTool } from './presentation/mcp/tools/mysql-describe-table.tool';
import { MysqlExecuteQueryTool } from './presentation/mcp/tools/mysql-execute-query.tool';
import { MysqlListConnectionsTool } from './presentation/mcp/tools/mysql-list-connections.tool';
import { MysqlListSchemasTool } from './presentation/mcp/tools/mysql-list-schemas.tool';
import { MysqlListTablesTool } from './presentation/mcp/tools/mysql-list-tables.tool';
import { MysqlSqlValidatorPort } from './application/ports/mysql-sql-validator.port';
import { MysqlSqlValidatorAdapter } from './infrastructure/adapters/mysql-sql-validator.adapter';
import { ListConnectionsUseCase } from './application/use-cases/list-connections.use-case';

@Module({
    imports: [
        ConfigModule,
    ],
    providers: [
        MysqlConfig,
        MysqlService,
        MysqlPoolMetricsCollectorAdapter,
        {
            provide: MysqlMetadataPort,
            useClass: MysqlMetadataAdapter,
        },
        {
            provide: MysqlQueryPort,
            useClass: MysqlQueryAdapter,
        },
        {
            provide: MysqlSqlValidatorPort,
            useClass: MysqlSqlValidatorAdapter,
        },
        {
            inject: [MysqlMetadataPort],
            provide: DescribeTableUseCase,
            useFactory: (port: MysqlMetadataPort) => new DescribeTableUseCase(port),
        },
        {
            inject: [MysqlSqlValidatorPort, MysqlQueryPort],
            provide: ExecuteQueryUseCase,
            useFactory: (validator: MysqlSqlValidatorPort, port: MysqlQueryPort) => new ExecuteQueryUseCase(validator, port),
        },
        {
            inject: [MysqlMetadataPort],
            provide: ListConnectionsUseCase,
            useFactory: (port: MysqlMetadataPort) => new ListConnectionsUseCase(port),
        },                         
        {
            inject: [MysqlMetadataPort],
            provide: ListSchemasUseCase,
            useFactory: (port: MysqlMetadataPort) => new ListSchemasUseCase(port),
        },
        {
            inject: [MysqlMetadataPort],
            provide: ListTablesUseCase,
            useFactory: (port: MysqlMetadataPort) => new ListTablesUseCase(port),
        }, 
        MysqlDescribeTableTool,
        MysqlExecuteQueryTool,
        MysqlListConnectionsTool,
        MysqlListSchemasTool,
        MysqlListTablesTool,
    ],
})
export class MysqlModule implements OnModuleInit {
    onModuleInit() {
        Logger.log('MysqlModule initialized');
    }
}