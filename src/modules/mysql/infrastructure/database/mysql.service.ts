import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Pool, createPool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import { MysqlConnection } from '../../domain/models/mysql-connection.model';
import { MysqlConfig } from '../../mysql.config';
import { MysqlConnectionInfo } from '../../domain/models/mysql-connection-info.model';
import { MysqlPoolMetrics } from '../../domain/models/mysql-pool-metrics.model';
import { MysqlQueryParameter } from '../../domain/types/mysql-query-parameter.type';

export interface MysqlPoolState {
    connectionsInUse: number;
    connectionsPending: number;
    poolMax: number;
}

@Injectable()
export class MysqlService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(MysqlService.name);
    private readonly pools = new Map<string, Pool>();
    private readonly poolStates = new Map<string, MysqlPoolState>();

    constructor(private readonly mysqlConfig: MysqlConfig) {}

    async onModuleInit(): Promise<void> {
        try {
            for (const connection of this.mysqlConfig.connections) {
                if (this.pools.has(connection.id)) {
                    throw new Error(`Duplicate MySQL connection: ${connection.id}`);
                }
                this.initializePool(connection);
                await this.ping(connection.id);
            }
            this.logger.log('MySQL database connections verified');
        } catch (error) {
            await this.onModuleDestroy();
            throw error;
        }
    }

    async onModuleDestroy(): Promise<void> {
        for (const [connectionId, pool] of this.pools) {
            try {
                await pool.end();

                this.pools.delete(connectionId);
                this.poolStates.delete(connectionId);

                this.logger.log(`MySQL pool closed: ${connectionId}`);
            } catch (error) {
                this.logger.error(`Error closing MySQL pool: ${connectionId}`, error instanceof Error ? error.stack : String(error));
            }
        }
    }

    private initializePool(connection: MysqlConnection): void {
        const pool = createPool({
            host: connection.host,
            port: connection.port,
            database: connection.database,
            user: connection.user,
            password: connection.password,
            connectionLimit: connection.connectionLimit,
            maxIdle: connection.maxIdle,
            idleTimeout: connection.idleTimeout,
            connectTimeout: connection.connectTimeout,
            waitForConnections: connection.waitForConnections,
            queueLimit: connection.queueLimit,
        });
        this.pools.set(connection.id, pool);
        this.poolStates.set(connection.id, {
            connectionsInUse: 0,
            connectionsPending: 0,
            poolMax: connection.connectionLimit,
        });
        this.logger.log(`MySQL pool initialized: ${connection.id}`);
    }

    private getPool(connectionId: string): Pool {
        const pool = this.pools.get(connectionId);
        if (!pool) {
            throw new Error(`MySQL connection not found: ${connectionId}`);
        }
        return pool;
    }
    
    getConnectionInfo(connectionId: string): MysqlConnectionInfo {
        const connection = this.mysqlConfig.connections.find(c => c.id === connectionId);
        if (!connection) {
            throw new Error(`MySQL connection not found: ${connectionId}`);
        }
        return this.toConnectionInfo(connection);
    }

    getConnectionsInfo(): MysqlConnectionInfo[] {
        return this.mysqlConfig.connections.map(
            connection => this.toConnectionInfo(connection),
        );
    }
    
    private toConnectionInfo(connection: MysqlConnection): MysqlConnectionInfo {
        return {
            id: connection.id,
            engine: connection.engine,
            description: connection.description,
            host: connection.host,
            port: connection.port,
            database: connection.database,
            allowedSchemas: connection.allowedSchemas?.slice(),
        };
    }

    private async getConnection(connectionId: string): Promise<PoolConnection> {
        const pool = this.getPool(connectionId);
        const state = this.getPoolState(connectionId);
        state.connectionsPending++;
        try {
            const connection = await pool.getConnection();
            state.connectionsInUse++;
            return connection;
        } finally {
            state.connectionsPending--;
        }
    }

    async ping(connectionId: string): Promise<boolean> {
        await this.executeQuery(connectionId, 'SELECT 1');
        return true;
    }

    async executeQuery<T extends RowDataPacket>(connectionId: string, sql: string, parameters: readonly MysqlQueryParameter[] = []): Promise<T[]> {
        return this.withConnection(connectionId, async connection => {
                const [rows] = await connection.execute<T[]>(sql, [...parameters],
            );
            return rows;
        });
    }

    async withConnection<T>(connectionId: string, callback: (connection: PoolConnection) => Promise<T>): Promise<T> {
        const connection = await this.getConnection(connectionId);
        try {
            return await callback(connection);
        } finally {
            this.releaseConnection(connectionId, connection);
        }
    }

    private getPoolState(connectionId: string): MysqlPoolState {
        const poolState = this.poolStates.get(connectionId);
        if (!poolState) {
            throw new Error(`MySQL pool state not found: ${connectionId}`);
        }
        return poolState;
    }

    private releaseConnection(connectionId: string, connection: PoolConnection): void {
        const poolState = this.getPoolState(connectionId);
        try {
            connection.release();
        } finally {
            poolState.connectionsInUse--;
        }
    }

    getPoolMetrics(): MysqlPoolMetrics[] {
        const metrics: MysqlPoolMetrics[] = [];
        for (const [connectionId, poolState] of this.poolStates) {
            metrics.push({
                connectionId,
                connectionsInUse: poolState.connectionsInUse,
                connectionsPending: poolState.connectionsPending,
                poolMax: poolState.poolMax,
            });
        }
        return metrics;
    }
}