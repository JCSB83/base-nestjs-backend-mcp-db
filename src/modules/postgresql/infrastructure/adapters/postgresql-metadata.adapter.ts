import { Injectable } from '@nestjs/common';
import { PostgreSQLMetadataPort } from '../../application/ports/postgresql-metadata.port';
import type { PostgreSQLSchema } from '../../domain/models/postgresql-schema.model';
import type { PostgreSQLTable } from '../../domain/models/postgresql-table.model';
import type { PostgreSQLColumn } from '../../domain/models/postgresql-column.model';
import { PostgreSQLService } from '../database/postgresql.service';
import { PostgreSQLConnectionInfo } from '../../domain/models/postgresql-connection-info.model';
import { PostgreSQLSchemaAccessPolicy } from '../../domain/policies/postgresql-schema-access.policy';

@Injectable()
export class PostgreSQLMetadataAdapter implements PostgreSQLMetadataPort {
    constructor(private readonly postgresqlService: PostgreSQLService) {}

    listConnections(): PostgreSQLConnectionInfo[] {
        return this.postgresqlService.getConnectionsInfo();
    }

    private getSchemaAccessPolicy(connectionId: string): PostgreSQLSchemaAccessPolicy | undefined {
        const connection = this.postgresqlService.getConnectionInfo(connectionId);
        if (!connection.allowedSchemas || connection.allowedSchemas.length === 0) {
            return undefined;
        }
        return new PostgreSQLSchemaAccessPolicy(connection.allowedSchemas);
    }

    async listSchemas(connectionId: string): Promise<PostgreSQLSchema[]> {
        const policy = this.getSchemaAccessPolicy(connectionId);
        const sql = `
            SELECT
                schema_name AS "name",
                schema_owner AS "owner"
            FROM information_schema.schemata
            WHERE schema_name NOT IN (
                'information_schema',
                'pg_catalog'
            )
                AND schema_name NOT LIKE 'pg_toast%'
                AND schema_name NOT LIKE 'pg_temp_%'
            ORDER BY schema_name
        `;

        return this.postgresqlService.executeQuery<PostgreSQLSchema>(connectionId, sql);
    }

    async listTables(connectionId: string, schema: string): Promise<PostgreSQLTable[]> {
        const normalizedSchema = schema.trim().toUpperCase();
        const policy = this.getSchemaAccessPolicy(connectionId);
        if (policy) {
            policy.assertAllowed(normalizedSchema);
        }

        const sql = `
            SELECT
                table_schema AS "schema",
                table_name AS "name",
                table_type AS "type"
            FROM information_schema.tables
            WHERE table_schema = $1
            ORDER BY table_name
        `;

        return this.postgresqlService.executeQuery<PostgreSQLTable>(connectionId, sql, [schema]);
    }

    async describeTable(connectionId: string, schema: string, table: string): Promise<PostgreSQLColumn[]> {
        const normalizedSchema = schema.trim().toUpperCase();
        const policy = this.getSchemaAccessPolicy(connectionId);
        if (policy) {
            policy.assertAllowed(normalizedSchema);
        }
                
        const sql = `
            SELECT
                column_name AS "name",
                ordinal_position AS "position",
                data_type AS "dataType",
                udt_name AS "udtName",
                character_maximum_length AS "maxLength",
                numeric_precision AS "precision",
                numeric_scale AS "scale",
                is_nullable = 'YES' AS "nullable",
                column_default AS "defaultValue",
                is_identity = 'YES' AS "isIdentity",
                is_generated = 'ALWAYS' AS "isGenerated"
            FROM information_schema.columns
            WHERE table_schema = $1
                AND table_name = $2
            ORDER BY ordinal_position
        `;

        return this.postgresqlService.executeQuery<PostgreSQLColumn>(connectionId, sql, [schema, table]);
    }
}