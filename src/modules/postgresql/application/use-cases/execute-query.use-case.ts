import { Injectable } from '@nestjs/common';
import type { PostgreSQLQueryPort } from '../ports/postgresql-query.port';

@Injectable()
export class ExecuteQueryUseCase {
    constructor(private readonly queryPort: PostgreSQLQueryPort) {}

    async execute(sql: string, parameters: readonly unknown[] = []): Promise<Record<string, unknown>[]> {
        return this.queryPort.executeQuery(sql, parameters);
    }
}