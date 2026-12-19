import type { PostgreSQLSchema } from '../../domain/models/postgresql-schema.model';
import type { PostgreSQLTable } from '../../domain/models/postgresql-table.model';
import type { PostgreSQLColumn } from '../../domain/models/postgresql-column.model';
import { PostgreSQLConnectionInfo } from '../../domain/models/postgresql-connection-info.model';

export abstract class PostgreSQLMetadataPort {
    abstract listConnections(): PostgreSQLConnectionInfo[];
    abstract listSchemas(connectionId: string): Promise<PostgreSQLSchema[]>;
    abstract listTables(connectionId: string, schema: string): Promise<PostgreSQLTable[]>;
    abstract describeTable(connectionId: string, schema: string, table: string): Promise<PostgreSQLColumn[]>;
}