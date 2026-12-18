import type { PostgreSQLSchema } from '../../domain/models/postgresql-schema.model';
import type { PostgreSQLTable } from '../../domain/models/postgresql-table.model';
import type { PostgreSQLColumn } from '../../domain/models/postgresql-column.model';

export abstract class PostgreSQLMetadataPort {
    abstract listSchemas(): Promise<PostgreSQLSchema[]>;
    abstract listTables(schema: string): Promise<PostgreSQLTable[]>;
    abstract describeTable(schema: string, table: string): Promise<PostgreSQLColumn[]>;
}