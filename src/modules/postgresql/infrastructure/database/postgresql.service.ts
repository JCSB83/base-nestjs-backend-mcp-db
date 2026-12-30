import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import type { PoolClient, QueryResultRow } from 'pg';
import { PostgreSQLConnection } from '../../domain/models/postgresql-connection.model';
import { PostgreSQLConfig } from '../../postgresql.config';
import { PostgreSQLConnectionInfo } from '../../domain/models/postgresql-connection-info.model';
import { PostgreSQLPoolMetrics } from '../../domain/models/postgresql-pool-metrics.model';

@Injectable()
export class PostgreSQLService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PostgreSQLService.name);
    private readonly pools = new Map<string, Pool>();

    constructor(private readonly postgreSQLConfig: PostgreSQLConfig) {}

    async onModuleInit(): Promise<void> {
        try {
            for (const connection of this.postgreSQLConfig.connections) {
                if (this.pools.has(connection.id)) {
                    throw new Error(`Duplicate PostgreSQL connection: ${connection.id}`);
                }
                this.initializePool(connection);
                await this.ping(connection.id);
            }
            this.logger.log('PostgreSQL database connections verified');
        } catch (error) {
            await this.onModuleDestroy();
            throw error;
        }
    }

    async onModuleDestroy(): Promise<void> {
        for (const [connectionId, pool] of this.pools) {
            try {
                await pool.end()
                this.pools.delete(connectionId);
                this.logger.log(`PostgreSQL pool closed: ${connectionId}`);
            } catch (error) {
                this.logger.error(`Error closing PostgreSQL pool: ${connectionId}`, error);
            }
        }
    }

    private initializePool(connection: PostgreSQLConnection): void {
        const pool = new Pool({
            host: connection.host,
            port: connection.port,
            database: connection.database,
            user: connection.user,
            password: connection.password,
            ssl: connection.ssl,
            min: connection.min,
            max: connection.max,
            idleTimeoutMillis: connection.idleTimeoutMillis,
            connectionTimeoutMillis: connection.connectionTimeoutMillis,
            statement_timeout: connection.statement_timeout,
            application_name: connection.application_name,
        });
        pool.on('error', (error: Error) => {
            this.logger.error(`Unexpected PostgreSQL pool error: ${connection.id}`, error.stack);
        });
        this.pools.set(connection.id, pool);
        this.logger.log(`PostgreSQL pool initialized: ${connection.id}`);
    }

    private getPool(connectionId: string): Pool {
        const pool = this.pools.get(connectionId);
        if (!pool) {
            throw new Error(`PostgreSQL connection not found: ${connectionId}`);
        }
        return pool;
    }
    
    getConnectionInfo(connectionId: string): PostgreSQLConnectionInfo {
        const connection = this.postgreSQLConfig.connections.find(c => c.id === connectionId);
        if (!connection) {
            throw new Error(`PostgreSQL connection not found: ${connectionId}`);
        }
        return this.toConnectionInfo(connection);
    }

    getConnectionsInfo(): PostgreSQLConnectionInfo[] {
        return this.postgreSQLConfig.connections.map(
            connection => this.toConnectionInfo(connection),
        );
    }
    
    private toConnectionInfo(connection: PostgreSQLConnection): PostgreSQLConnectionInfo {
        return {
            id: connection.id,
            description: connection.description,
            host: connection.host,
            port: connection.port,
            database: connection.database,
            allowedSchemas: connection.allowedSchemas
        };
    }

    private async getConnection(connectionId: string): Promise<PoolClient> {
        return this.getPool(connectionId).connect();
    }

    async ping(connectionId: string): Promise<boolean> {
        await this.executeQuery(connectionId, 'SELECT 1');
        return true;
    }

    async executeQuery<T extends QueryResultRow>(connectionId: string, sql: string, parameters: readonly unknown[] = []): Promise<T[]> {
        return this.withConnection(connectionId, async connection => {
            const result = await connection.query<T>(sql, [...parameters]);
            return result.rows;
        });
    }

    async withConnection<T>(connectionId: string, callback: (connection: PoolClient) => Promise<T>): Promise<T> {
        const connection = await this.getConnection(connectionId);
        try {
            return await callback(connection);
        } finally {
            this.releaseConnection(connectionId, connection);
        }
    }

    private releaseConnection(connectionId: string, connection: PoolClient): void {
        try {
            connection.release();
        } finally {
            
        }
    }

    getPoolMetrics(): PostgreSQLPoolMetrics[] {
        const metrics: PostgreSQLPoolMetrics[] = [];
        for (const [connectionId, pool] of this.pools) {
            metrics.push({
                connectionId,
                connectionsOpen: pool.totalCount,
                connectionsInUse: pool.totalCount - pool.idleCount,
                connectionsIdle: pool.idleCount,
                connectionsWaiting: pool.waitingCount,
                poolMin: pool.options.min ?? 0,
                poolMax: pool.options.max ?? 10,
            });
        }
        return metrics;
    }
}