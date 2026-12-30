import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import * as Joi from 'joi';
import { PostgreSQLConnection } from './domain/models/postgresql-connection.model';

@Injectable()
export class PostgreSQLConfig {
    private readonly _connections: PostgreSQLConnection[];

    constructor(private readonly configService: ConfigService) {
        const path = resolve(
            process.cwd(),
            this.configService.getOrThrow<string>('CONNECTIONS_FILE'),
        );
        const content = readFileSync(path, 'utf8');
        const data = JSON.parse(content);
        this._connections = (data.postgresql ?? []) as PostgreSQLConnection[];
    }

    get connections(): PostgreSQLConnection[] { 
        return [...this._connections]; 
    };

    get maxRows(): number { return this.configService.getOrThrow<number>('POSTGRES_MAX_ROWS'); }
    get queryTimeout(): number { return this.configService.getOrThrow<number>('POSTGRES_QUERY_TIMEOUT'); }
}

export const postgresqlConfigSchema = Joi.object({
    CONNECTIONS_FILE: Joi.string().default('config/connections.json'),
    POSTGRES_MAX_ROWS: Joi.number().integer().min(1).empty('').default(100),
    POSTGRES_QUERY_TIMEOUT: Joi.number().integer().min(1).empty('').default(30000),
});