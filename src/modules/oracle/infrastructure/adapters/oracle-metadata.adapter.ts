import { Injectable } from '@nestjs/common';
import { OracleMetadataPort } from '../../application/ports/oracle-metadata.port';
import type { OracleSchema } from '../../domain/models/oracle-schema.model';
import type { OracleTable } from '../../domain/models/oracle-table.model';
import type { OracleColumn } from '../../domain/models/oracle-column.model';
import { OracleService } from '../database/oracle.service';
import { OracleConnectionInfo } from '../../domain/models/oracle-connection-info.model';

@Injectable()
export class OracleMetadataAdapter implements OracleMetadataPort {
    constructor(private readonly oracleService: OracleService) {}

    listConnections(): OracleConnectionInfo[] {
        return this.oracleService.getConnections();
    }

    async listSchemas(connectionId: string): Promise<OracleSchema[]> {
        const rows = await this.oracleService.executeQuery<{
            SCHEMA_NAME: string;
        }>(connectionId, `
            SELECT DISTINCT OWNER AS SCHEMA_NAME
            FROM ALL_TABLES
            ORDER BY OWNER
        `);
        return rows.map(row => ({
            name: row.SCHEMA_NAME,
        }));
    }

    async listTables(connectionId: string, schema: string): Promise<OracleTable[]> {
        const rows = await this.oracleService.executeQuery<{
            TABLE_NAME: string;
        }>(
            connectionId,
            `
                SELECT TABLE_NAME
                FROM ALL_TABLES
                WHERE OWNER = :schema
                ORDER BY TABLE_NAME
            `,
            {
                schema: schema.toUpperCase(),
            },
        );

        return rows.map(row => ({
            name: row.TABLE_NAME,
        }));
    }

    async describeTable(connectionId: string, schema: string, table: string): Promise<OracleColumn[]> {
        const rows = await this.oracleService.executeQuery<{
            COLUMN_NAME: string;
            DATA_TYPE: string;
            DATA_LENGTH: number;
            DATA_PRECISION: number | null;
            DATA_SCALE: number | null;
            NULLABLE: string;
        }>(
            connectionId,
            `
                SELECT
                    COLUMN_NAME,
                    DATA_TYPE,
                    DATA_LENGTH,
                    DATA_PRECISION,
                    DATA_SCALE,
                    NULLABLE
                FROM ALL_TAB_COLUMNS
                WHERE OWNER = :schema
                  AND TABLE_NAME = :tableName
                ORDER BY COLUMN_ID
            `,
            {
                schema: schema.toUpperCase(),
                tableName: table.toUpperCase(),
            },
        );

        return rows.map(row => ({
            name: row.COLUMN_NAME,
            dataType: row.DATA_TYPE,
            dataLength: row.DATA_LENGTH,
            precision: row.DATA_PRECISION,
            scale: row.DATA_SCALE,
            nullable: row.NULLABLE === 'Y',
        }));
    }
}