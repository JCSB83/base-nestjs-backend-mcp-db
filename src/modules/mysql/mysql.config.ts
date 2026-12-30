import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import * as Joi from 'joi';
import { MysqlConnection } from './domain/models/mysql-connection.model';

@Injectable()
export class MysqlConfig {
    private readonly _connections: MysqlConnection[];

    constructor(private readonly configService: ConfigService) {
        const path = resolve(
            process.cwd(),
            this.configService.getOrThrow<string>('CONNECTIONS_FILE'),
        );
        const content = readFileSync(path, 'utf8');
        const data = JSON.parse(content);
        this._connections = (data.mysql ?? []) as MysqlConnection[];
    }

    get connections(): MysqlConnection[] { 
        return [...this._connections]; 
    };

    get maxRows(): number { return this.configService.getOrThrow<number>('MYSQL_MAX_ROWS'); }
    get queryTimeout(): number { return this.configService.getOrThrow<number>('MYSQL_QUERY_TIMEOUT'); }
}

export const postgresqlConfigSchema = Joi.object({
    CONNECTIONS_FILE: Joi.string().default('config/connections.json'),
    MYSQL_MAX_ROWS: Joi.number().integer().min(1).empty('').default(100),
    MYSQL_QUERY_TIMEOUT: Joi.number().integer().min(1).empty('').default(30000),
});