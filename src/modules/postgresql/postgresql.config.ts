import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Joi from 'joi';

@Injectable()
export class PostgreSQLConfig {
    constructor(private readonly configService: ConfigService) {}

    get host(): string { return this.configService.getOrThrow<string>('POSTGRES_HOST'); }
    get port(): number { return this.configService.getOrThrow<number>('POSTGRES_PORT'); }
    get database(): string { return this.configService.getOrThrow<string>('POSTGRES_DATABASE'); }
    get user(): string { return this.configService.getOrThrow<string>('POSTGRES_USER'); }
    get password(): string { return this.configService.getOrThrow<string>('POSTGRES_PASSWORD'); }
    get ssl(): boolean { return this.configService.getOrThrow<boolean>('POSTGRES_SSL'); }
    get poolMin(): number { return this.configService.getOrThrow<number>('POSTGRES_POOL_MIN'); }
    get poolMax(): number { return this.configService.getOrThrow<number>('POSTGRES_POOL_MAX'); }
    get idleTimeout(): number { return this.configService.getOrThrow<number>('POSTGRES_IDLE_TIMEOUT'); }
    get connectionTimeout(): number { return this.configService.getOrThrow<number>('POSTGRES_CONNECTION_TIMEOUT'); }
    get queryTimeout(): number { return this.configService.getOrThrow<number>('POSTGRES_QUERY_TIMEOUT'); }
    get maxRows(): number { return this.configService.getOrThrow<number>('POSTGRES_MAX_ROWS'); }
    get allowedSchemas(): string[] { return this.configService.getOrThrow<string>('POSTGRES_ALLOWED_SCHEMAS')
        .split(',')
        .map(schema => schema.trim())
        .filter(Boolean);
    }    
}

export const postgresqlConfigSchema = Joi.object({
    POSTGRES_HOST: Joi.string().required(),
    POSTGRES_PORT: Joi.number().required(),
    POSTGRES_DATABASE: Joi.string().required(),
    POSTGRES_USER: Joi.string().required(),
    POSTGRES_PASSWORD: Joi.string().required(),
    POSTGRES_SSL: Joi.boolean().required(),
    POSTGRES_POOL_MIN: Joi.number().required(),
    POSTGRES_POOL_MAX: Joi.number().required(),
    POSTGRES_IDLE_TIMEOUT: Joi.number().required(),
    POSTGRES_CONNECTION_TIMEOUT: Joi.number().required(),
    POSTGRES_QUERY_TIMEOUT: Joi.number().required(),
    POSTGRES_ALLOWED_SCHEMAS: Joi.string().required(),
});