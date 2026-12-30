import { MysqlConnectionInfo } from '../../domain/models/mysql-connection-info.model';
import { MysqlSchema } from '../../domain/models/mysql-schema.model';
import { MysqlTable } from '../../domain/models/mysql-table.model';
import { MysqlColumn } from '../../domain/models/mysql-column.model';

export abstract class MysqlMetadataPort {
    abstract listConnections(): MysqlConnectionInfo[];
    abstract listSchemas(connectionId: string): Promise<MysqlSchema[]>;
    abstract listTables(connectionId: string, schema: string): Promise<MysqlTable[]>;
    abstract describeTable(connectionId: string, schema: string, table: string): Promise<MysqlColumn[]>;
}