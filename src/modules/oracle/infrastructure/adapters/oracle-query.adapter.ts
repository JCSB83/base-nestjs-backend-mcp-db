import { Injectable } from '@nestjs/common';
import { OracleQueryPort } from '../../application/ports/oracle-query.port';
import { OracleService } from '../database/oracle.service';
import { OracleQueryParameter } from '../../domain/models/oracle-query-parameter.model';
import { OracleQueryResult } from '../../domain/models/oracle-query-result.model';
import oracledb from 'oracledb';
import { OracleConfig } from '../../oracle.config';
import { OracleSqlValidatorPort } from '../../application/ports/oracle-sql-validator.port';

@Injectable()
export class OracleQueryAdapter implements OracleQueryPort {
    constructor(private readonly oracleService: OracleService,
                private readonly config: OracleConfig,
                private readonly sqlValidator: OracleSqlValidatorPort) {}

    async execute(connectionId: string, sql: string, parameters: OracleQueryParameter[] = []): Promise<OracleQueryResult> {
        this.oracleService.getConnectionInfo(connectionId);
        this.sqlValidator.validate(sql);
        const statement = sql.trim();

        return this.oracleService.withConnection(connectionId, async connection => {
            connection.callTimeout = this.config.callTimeout;
            const result = await connection.execute<Record<string, unknown>>(
                statement,
                parameters,
                {
                    outFormat: oracledb.OUT_FORMAT_OBJECT,
                    maxRows: this.config.maxRows,
                    autoCommit: false,
                });
            const rows = result.rows ?? [];
            return {
                rowCount: rows.length,
                rows,
            };
        });
    }
}