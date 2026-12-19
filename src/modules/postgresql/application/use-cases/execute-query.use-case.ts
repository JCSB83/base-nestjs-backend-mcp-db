import { Injectable } from '@nestjs/common';
import type { PostgreSQLQueryPort } from '../ports/postgresql-query.port';
import { PostgresqlSqlValidatorPort } from '../ports/postgresql-sql-validator.port';

@Injectable()
export class ExecuteQueryUseCase {
    constructor(
        private readonly sqlValidator: PostgresqlSqlValidatorPort,
        private readonly queryPort: PostgreSQLQueryPort) {}

    async execute(connectionId: string, sql: string, parameters: readonly unknown[] = []): Promise<Record<string, unknown>[]> {
        this.sqlValidator.validate(sql);
        return this.queryPort.executeQuery(connectionId, sql, parameters);
    }
}