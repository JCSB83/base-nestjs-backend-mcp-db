import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import type { PoolClient, QueryResultRow } from 'pg';

@Injectable()
export class PostgreSQLService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PostgreSQLService.name);
    private pool!: Pool;

    constructor(private readonly configService: ConfigService) {}

    async onModuleInit(): Promise<void> {
        await this.initializePool();
    }

    async onModuleDestroy(): Promise<void> {
        if (this.pool) {
            await this.pool.end();
            this.logger.log('PostgreSQL connection pool closed');
        }
    }

    private async initializePool(): Promise<void> {
        this.pool = new Pool({
            host: this.configService.getOrThrow<string>('POSTGRES_HOST'),
            port: this.configService.getOrThrow<number>('POSTGRES_PORT'),
            database: this.configService.getOrThrow<string>('POSTGRES_DATABASE'),
            user: this.configService.getOrThrow<string>('POSTGRES_USER'),
            password: this.configService.getOrThrow<string>('POSTGRES_PASSWORD'),
            ssl: this.configService.getOrThrow<boolean>('POSTGRES_SSL'),
            min: this.configService.getOrThrow<number>('POSTGRES_POOL_MIN'),
            max: this.configService.getOrThrow<number>('POSTGRES_POOL_MAX'),
            idleTimeoutMillis: this.configService.getOrThrow<number>('POSTGRES_IDLE_TIMEOUT'),
            connectionTimeoutMillis: this.configService.getOrThrow<number>('POSTGRES_CONNECTION_TIMEOUT'),
            statement_timeout: this.configService.getOrThrow<number>('POSTGRES_QUERY_TIMEOUT'),
            application_name: 'mcp-postgresql',
        });

        this.pool.on('error', (error: Error) => {
            this.logger.error(
                'Unexpected PostgreSQL pool error',
                error.stack,
            );
        });

        try {
            await this.ping();
            this.logger.log('PostgreSQL connection pool initialized');
        } catch (error) {
            await this.pool.end();
            throw error;
        }
    }

    async getConnection(): Promise<PoolClient> {
        return this.pool.connect();
    }

    async ping(): Promise<boolean> {
        await this.pool.query('SELECT 1');
        return true;
    }

    async executeQuery<T extends QueryResultRow>(sql: string, parameters: readonly unknown[] = []): Promise<T[]> {
        const result = await this.pool.query<T>(sql, [...parameters]);
        return result.rows;
    }
}