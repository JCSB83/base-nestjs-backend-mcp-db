import { Logger, Module, OnModuleInit } from "@nestjs/common";
import { OracleConfig } from "./oracle.config";
import { OracleService } from "./infrastructure/database/oracle.service";
import { OraclePoolMetricsCollectorAdapter } from "./infrastructure/adapters/oracle-pool-metrics-collector.adapter";
import { OracleMetadataPort } from "./application/ports/oracle-metadata.port";
import { OracleMetadataAdapter } from "./infrastructure/adapters/oracle-metadata.adapter";
import { OracleQueryPort } from "./application/ports/oracle-query.port";
import { OracleQueryAdapter } from "./infrastructure/adapters/oracle-query.adapter";
import { DescribeTableUseCase } from "./application/use-cases/describe-table.use-case";
import { ExecuteQueryUseCase } from "./application/use-cases/execute-query.use-case";
import { ListConnectionsUseCase } from "./application/use-cases/list-connections.use-case";
import { ListSchemasUseCase } from "./application/use-cases/list-schemas.use-case";
import { ListTablesUseCase } from "./application/use-cases/list-tables.use-case";
import { OracleDescribeTableTool } from "./presentation/mcp/tools/oracle-describe-table.tool";
import { OracleExecuteQueryTool } from "./presentation/mcp/tools/oracle-execute-query.tool";
import { OracleListSchemasTool } from "./presentation/mcp/tools/oracle-list-schemas.tool";
import { OracleListTablesTool } from "./presentation/mcp/tools/oracle-list-tables.tool";
import { OracleSqlValidatorPort } from "./application/ports/oracle-sql-validator.port";
import { OracleSqlValidatorAdapter } from "./infrastructure/adapters/oracle-sql-validator.adapter";
import { OracleListConnectionsTool } from "./presentation/mcp/tools/oracle-list-connections.tool";

@Module({
    providers: [
        OracleConfig,
        OracleService,
        OraclePoolMetricsCollectorAdapter,
        {
            provide: OracleMetadataPort,
            useClass: OracleMetadataAdapter,
        },
        {
            provide: OracleQueryPort,
            useClass: OracleQueryAdapter,
        },
        {
            provide: OracleSqlValidatorPort,
            useClass: OracleSqlValidatorAdapter
        },
        {
            inject: [OracleMetadataPort],
            provide: DescribeTableUseCase,
            useFactory: (port: OracleMetadataPort) => new DescribeTableUseCase(port),
        },
        {
            inject: [OracleSqlValidatorPort, OracleQueryPort],
            provide: ExecuteQueryUseCase,
            useFactory: (validator: OracleSqlValidatorPort, port: OracleQueryPort) => new ExecuteQueryUseCase(validator, port),
        },
        {
            inject: [OracleMetadataPort],
            provide: ListConnectionsUseCase,
            useFactory: (port: OracleMetadataPort) => new ListConnectionsUseCase(port),
        },
        {
            inject: [OracleMetadataPort],
            provide: ListSchemasUseCase,
            useFactory: (port: OracleMetadataPort) => new ListSchemasUseCase(port),
        },
        {
            inject: [OracleMetadataPort],
            provide: ListTablesUseCase,
            useFactory: (port: OracleMetadataPort) => new ListTablesUseCase(port),
        },
        OracleDescribeTableTool,
        OracleExecuteQueryTool,
        OracleListConnectionsTool,
        OracleListSchemasTool,
        OracleListTablesTool,
    ],
    exports: [
        OracleDescribeTableTool,
        OracleExecuteQueryTool,
        OracleListConnectionsTool,
        OracleListSchemasTool,
        OracleListTablesTool,
    ],
})
export class OracleModule implements OnModuleInit {
    onModuleInit() {
        Logger.log('OracleModule initialized');
    }
}