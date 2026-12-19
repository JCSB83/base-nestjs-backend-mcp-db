import { Injectable } from '@nestjs/common';
import { OracleQueryPort } from '../ports/oracle-query.port';
import { OracleQueryParameter } from '../../domain/models/oracle-query-parameter.model';
import { OracleQueryResult } from '../../domain/models/oracle-query-result.model';
import { OracleSqlValidatorPort } from '../ports/oracle-sql-validator.port';

@Injectable()
export class ExecuteQueryUseCase {
    constructor(
        private readonly sqlValidator: OracleSqlValidatorPort,
        private readonly queryPort: OracleQueryPort,
    ) {}

    async execute(connectionId: string, sql: string, parameters: OracleQueryParameter[] = []): Promise<OracleQueryResult> {
        this.sqlValidator.validate(sql);
        return this.queryPort.execute(connectionId, sql, parameters);
    }
}