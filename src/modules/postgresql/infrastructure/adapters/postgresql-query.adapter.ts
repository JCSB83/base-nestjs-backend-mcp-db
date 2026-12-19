import { Injectable } from '@nestjs/common';
import { parse } from 'pgsql-ast-parser';
import { PostgreSQLQueryPort } from '../../application/ports/postgresql-query.port';
import { PostgreSQLConfig } from '../../postgresql.config';
import { PostgreSQLService } from '../database/postgresql.service';

@Injectable()
export class PostgreSQLQueryAdapter implements PostgreSQLQueryPort {
    constructor(private readonly postgresqlService: PostgreSQLService,
                private readonly config: PostgreSQLConfig) {}

    async executeQuery(connectionId: string, sql: string, parameters: readonly unknown[] = []): Promise<Record<string, unknown>[]> {
        this.validateQuery(sql);

        const normalizedSql = sql.trim().replace(/;\s*$/, '');
        const limitedSql = `SELECT * FROM (${normalizedSql}) AS mcp_result LIMIT ${this.config.maxRows}`;
        const client = await this.postgresqlService.getConnection(connectionId);
        let destroyConnection = false;

        try {
            await client.query('BEGIN READ ONLY');
            await client.query(`SELECT set_config('statement_timeout', $1, true)`, [String(this.config.queryTimeout)]);
            const result = await client.query<Record<string, unknown>>(limitedSql, [...parameters]);
            await client.query('COMMIT');
            return result.rows;
        } catch (error) {
            try {
                await client.query('ROLLBACK');
            } catch {
                destroyConnection = true;
            }
            throw error;
        } finally {
            client.release(destroyConnection);
        }
    }

    private validateQuery(sql: string): void {
        if (!sql.trim()) {
            throw new Error('SQL query cannot be empty');
        }
        const statements = parse(sql);
        if (statements.length !== 1) {
            throw new Error('Only one SQL statement is allowed');
        }
        const statement = statements[0];
        if (statement.type !== 'select') {
            throw new Error('Only SELECT statements are allowed');
        }
    }
}