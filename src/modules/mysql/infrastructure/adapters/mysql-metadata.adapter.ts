import { Injectable } from '@nestjs/common';
import { MysqlMetadataPort } from '../../application/ports/mysql-metadata.port';
import type { MysqlSchema } from '../../domain/models/mysql-schema.model';
import type { MysqlTable } from '../../domain/models/mysql-table.model';
import type { MysqlColumn } from '../../domain/models/mysql-column.model';
import { MysqlService } from '../database/mysql.service';
import { MysqlConnectionInfo } from '../../domain/models/mysql-connection-info.model';
import { MysqlSchemaAccessPolicy } from '../../domain/policies/mysql-schema-access.policy';
import { RowDataPacket } from 'mysql2/promise';

@Injectable()
export class MysqlMetadataAdapter implements MysqlMetadataPort {
    constructor(private readonly mysqlService: MysqlService) {}

    listConnections(): MysqlConnectionInfo[] {
        return this.mysqlService.getConnectionsInfo();
    }

    private getSchemaAccessPolicy(connectionId: string): MysqlSchemaAccessPolicy | undefined {
        const connection = this.mysqlService.getConnectionInfo(connectionId);
        if (!connection.allowedSchemas || connection.allowedSchemas.length === 0) {
            return undefined;
        }
        return new MysqlSchemaAccessPolicy(connection.allowedSchemas);
    }

    async listSchemas(connectionId: string): Promise<MysqlSchema[]> {
        const policy = this.getSchemaAccessPolicy(connectionId);
        const sql = `
            SELECT schema_name AS name,
                   default_character_set_name AS characterSet,
                   default_collation_name AS collation
            FROM information_schema.schemata
            WHERE schema_name NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')
            ORDER BY schema_name
        `;
        const schemas = await this.mysqlService.executeQuery<MysqlSchema & RowDataPacket>(connectionId, sql); 
        if (!policy) {
            return schemas;
        }
        return schemas.filter(schema => policy.isAllowed(schema.name));
    }

    async listTables(connectionId: string, schema: string): Promise<MysqlTable[]> {
        const normalizedSchema = schema.trim().toUpperCase();
        const policy = this.getSchemaAccessPolicy(connectionId);
        if (policy) {
            policy.assertAllowed(normalizedSchema);
        }

        const sql = `
            SELECT table_schema AS \`schema\`,
                   table_name AS name,
                   table_type AS type
            FROM information_schema.tables
            WHERE BINARY table_schema = ?
            ORDER BY table_name
        `;

        return this.mysqlService.executeQuery<MysqlTable & RowDataPacket>(connectionId, sql, [normalizedSchema]);
    }

    async describeTable(connectionId: string, schema: string, table: string): Promise<MysqlColumn[]> {
        const normalizedSchema = schema.trim();
        const normalizedTable = table.trim();
        const policy = this.getSchemaAccessPolicy(connectionId);
        if (policy) {
            policy.assertAllowed(normalizedSchema);
        }
                
        const sql = `
            SELECT
                column_name AS name,
                ordinal_position AS position,
                data_type AS dataType,
                column_type AS columnType,
                character_maximum_length AS maxLength,
                numeric_precision AS \`precision\`,
                numeric_scale AS scale,
                is_nullable = 'YES' AS nullable,
                column_default AS defaultValue,
                extra LIKE '%auto_increment%' AS isAutoIncrement,
                (
                    generation_expression IS NOT NULL
                    AND generation_expression <> ''
                ) AS isGenerated,
                column_key AS columnKey,
                column_comment AS comment
            FROM information_schema.columns
            WHERE BINARY table_schema = ?
                AND BINARY table_name = ?
            ORDER BY ordinal_position
        `;

        const columns = await this.mysqlService.executeQuery<MysqlColumn & RowDataPacket>(connectionId, sql, [normalizedSchema,normalizedTable]);
        return columns.map(column => ({
            ...column,
            nullable: Boolean(column.nullable),
            isAutoIncrement: Boolean(column.isAutoIncrement),
            isGenerated: Boolean(column.isGenerated),
        }));
    }
}