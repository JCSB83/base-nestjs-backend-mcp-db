import { Injectable } from '@nestjs/common';
import { MysqlQueryPort } from '../../application/ports/mysql-query.port';
import { MysqlConfig } from '../../mysql.config';
import { MysqlService } from '../database/mysql.service';
import { RowDataPacket } from 'mysql2/promise';
import { MysqlQueryParameter } from '../../domain/types/mysql-query-parameter.type';
import { MysqlSqlValidatorPort } from '../../application/ports/mysql-sql-validator.port';

@Injectable()
export class MysqlQueryAdapter implements MysqlQueryPort {
    constructor(private readonly mysqlService: MysqlService,
                private readonly config: MysqlConfig,
                private readonly sqlValidator: MysqlSqlValidatorPort) {}

    async executeQuery(connectionId: string, sql: string, parameters: readonly MysqlQueryParameter[] = []): Promise<Record<string, unknown>[]> {
        const connectionInfo = this.mysqlService.getConnectionInfo(connectionId);
        this.sqlValidator.validate(sql, connectionInfo.engine);

        const normalizedSql = sql.trim().replace(/;\s*$/, '');
        const limitedSql = `SELECT * FROM (${normalizedSql}) AS mcp_result LIMIT ${this.config.maxRows}`;
        return this.mysqlService.withConnection(connectionId, async connection => {
                try {
                    await connection.query('START TRANSACTION READ ONLY');
                    const [rows] = await connection.execute<RowDataPacket[]>(limitedSql, [...parameters]);
                    await connection.commit();
                    return rows;
                } catch (error) {
                    try {
                        await connection.rollback();
                    } catch {
                        connection.destroy();
                    }
                    throw error;
                }
            }
        );
    }
}