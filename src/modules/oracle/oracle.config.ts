import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import * as Joi from 'joi';
import { OracleConnection } from './domain/models/oracle-connection.model';

@Injectable()
export class OracleConfig {
    private readonly _connections: OracleConnection[];

    constructor(private readonly configService: ConfigService) {
        const path = resolve(
            process.cwd(),
            this.configService.getOrThrow<string>('CONNECTIONS_FILE'),
        );
        const content = readFileSync(path, 'utf8');
        const data = JSON.parse(content);
        this._connections = (data.oracle ?? []) as OracleConnection[];
    }

    get connections(): OracleConnection[] { 
        return [...this._connections]; 
    };

    get mode(): string { return this.configService.getOrThrow<string>('ORACLE_MODE'); }
    get oracleClienteLibDir(): string | undefined { return this.configService.get<string>('ORACLE_CLIENT_LIB_DIR'); }
    get maxRows(): number { return this.configService.getOrThrow<number>('ORACLE_MAX_ROWS'); }
    get callTimeout(): number { return this.configService.getOrThrow<number>('ORACLE_CALLTIMEOUT'); }
}

export const oracleConfigSchema = Joi.object({
    CONNECTIONS_FILE: Joi.string().default('config/connections.json'),
    ORACLE_MODE: Joi.string().valid('thin', 'thick').default('thin'),
    ORACLE_CLIENT_LIB_DIR: Joi.string().optional().empty(''),
    ORACLE_MAX_ROWS: Joi.number().integer().min(1).empty('').default(100),
    ORACLE_CALLTIMEOUT: Joi.number().integer().min(1).empty('').default(30000),
});