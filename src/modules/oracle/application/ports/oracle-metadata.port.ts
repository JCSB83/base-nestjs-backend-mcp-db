import type { OracleSchema } from '../../domain/models/oracle-schema.model';
import type { OracleTable } from '../../domain/models/oracle-table.model';
import type { OracleColumn } from '../../domain/models/oracle-column.model';
import { OracleConnectionInfo } from '../../domain/models/oracle-connection-info.model';

export abstract class OracleMetadataPort {
    abstract listConnections(): OracleConnectionInfo[];
    abstract listSchemas(connectionId: string): Promise<OracleSchema[]>;
    abstract listTables(connectionId: string, schema: string): Promise<OracleTable[]>;
    abstract describeTable(connectionId: string, schema: string, table: string): Promise<OracleColumn[]>;
}