import { Injectable } from '@nestjs/common';
import type { MysqlQueryPort } from '../ports/mysql-query.port';
import { MysqlSqlValidatorPort } from '../ports/mysql-sql-validator.port';

@Injectable()
export class ExecuteQueryUseCase {
    constructor(
        private readonly sqlValidator: MysqlSqlValidatorPort,
        private readonly queryPort: MysqlQueryPort) {}

    async execute(connectionId: string, sql: string, parameters: readonly unknown[] = []): Promise<Record<string, unknown>[]> {
        this.sqlValidator.validate(sql);
        return this.queryPort.executeQuery(connectionId, sql, parameters);
    }
}