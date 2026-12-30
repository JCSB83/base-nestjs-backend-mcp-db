import { Injectable } from '@nestjs/common';
import { Parser } from 'node-sql-parser';
import { PostgreSQLQueryPort } from '../../application/ports/postgresql-query.port';
import { PostgreSQLConfig } from '../../postgresql.config';
import { PostgreSQLService } from '../database/postgresql.service';
import { PostgresqlSqlValidatorPort } from '../../application/ports/postgresql-sql-validator.port';

@Injectable()
export class PostgreSQLQueryAdapter implements PostgreSQLQueryPort {
    private readonly parser = new Parser();

    constructor(private readonly postgresqlService: PostgreSQLService,
                private readonly config: PostgreSQLConfig,
                private readonly sqlValidator: PostgresqlSqlValidatorPort) {}

    async executeQuery(connectionId: string, sql: string, parameters: readonly unknown[] = []): Promise<Record<string, unknown>[]> {
        this.postgresqlService.getConnectionInfo(connectionId);
        this.sqlValidator.validate(sql);

        const normalizedSql = sql.trim().replace(/;\s*$/, '');
        const limitedSql = `SELECT * FROM (${normalizedSql}) AS mcp_result LIMIT ${this.config.maxRows}`;

        return this.postgresqlService.withConnection(connectionId, async connection => {
            try {
                await connection.query('BEGIN READ ONLY');
                await connection.query(`SELECT set_config('statement_timeout', $1, true)`, [String(this.config.queryTimeout)]);
                const result = await connection.query<Record<string, unknown>>(limitedSql, [...parameters]);
                await connection.query('COMMIT');
                return result.rows;
            } catch (error) {
                try {
                    await connection.query('ROLLBACK');
                } catch {
                    
                }
                throw error;
            }
        });      
    }
}