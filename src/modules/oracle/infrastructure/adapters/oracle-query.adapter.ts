import { Injectable } from '@nestjs/common';
import { OracleQueryPort } from '../../application/ports/oracle-query.port';
import { OracleService } from '../database/oracle.service';
import { OracleQueryParameter } from '../../domain/models/oracle-query-parameter.model';
import { OracleQueryResult } from '../../domain/models/oracle-query-result.model';
import oracledb from 'oracledb';

@Injectable()
export class OracleQueryAdapter implements OracleQueryPort {
    constructor(private readonly oracleService: OracleService) {}

    async execute(connectionId: string, sql: string, parameters: OracleQueryParameter[] = []): Promise<OracleQueryResult> {
        const statement = sql.trim();
        if (!/^SELECT\b/i.test(statement)) {
            throw new Error('Only SELECT statements are allowed');
        }
        const connection = await this.oracleService.getConnection(connectionId);
        try {
            connection.callTimeout = 30_000;
            const result = await connection.execute<Record<string, unknown>>(
                statement,
                parameters,
                {
                    outFormat: oracledb.OUT_FORMAT_OBJECT,
                    maxRows: 1000,
                    autoCommit: false,
                },
            );
            const rows = result.rows ?? [];
            return {
                rowCount: rows.length,
                rows,
            };
        } finally {
            await connection.close();
        }
    }
}