import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleConfig } from '../../oracle.config';
import { OracleConnection } from '../../domain/models/oracle-connection.model';
import { OracleConnectionInfo } from '../../domain/models/oracle-connection-info.model';
import { OraclePoolMetrics } from '../../domain/models/oracle-pool-metrics.model';

interface OraclePoolContext {
    pool: oracledb.Pool;
    callTimeout: number;
}

@Injectable()
export class OracleService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(OracleService.name);
    private readonly pools = new Map<string, OraclePoolContext>();

    constructor(private readonly oracleConfig: OracleConfig) {}

    async onModuleInit(): Promise<void> {
        this.initializeDriver();
        try {
            for (const connection of this.oracleConfig.connections) {
                if (this.pools.has(connection.id)) {
                    throw new Error(`Duplicate Oracle connection: ${connection.id}`);
                }
                await this.initializePool(connection);
                await this.ping(connection.id);
            }
            this.logger.log('Oracle database connections verified');
        } catch (error) {
            await this.onModuleDestroy();
            throw error;
        }
    }

    async onModuleDestroy(): Promise<void> {
        for (const [connectionId, poolContext] of this.pools) {
            try {
                await poolContext.pool.close(10);
                this.pools.delete(connectionId);
                this.logger.log(`Oracle pool closed: ${connectionId}`);
            } catch (error) {
                this.logger.error(`Error closing Oracle pool: ${connectionId}`, error);
            }
        }
    }

    private initializeDriver(): void {
        const mode = this.oracleConfig.mode;
        if (mode === 'thick') {
            const libDir = this.oracleConfig.oracleClienteLibDir;
            oracledb.initOracleClient(
                libDir ? { libDir } : undefined,
            );
        }
        this.logger.log(`Oracle driver initialized in ${mode} mode`);
    }

    private async initializePool(connection: OracleConnection): Promise<void> {
        const pool = await oracledb.createPool({
            user: connection.user,
            password: connection.password,
            connectString: connection.connectString,
            poolMin: connection.poolMin,
            poolMax: connection.poolMax,
            poolIncrement: connection.poolIncrement,
            poolTimeout: connection.poolTimeout,
            queueTimeout: connection.queueTimeout,
            queueMax: connection.queueMax,
            enableStatistics: true
        });
        this.pools.set(connection.id, {
            pool,
            callTimeout: connection.callTimeout
        });
        this.logger.log(`Oracle pool initialized: ${connection.id}`);
    }

    private getPoolContext(connectionId: string): OraclePoolContext {
        const poolContext = this.pools.get(connectionId);
        if (!poolContext) {
            throw new Error(`Oracle connection not found: ${connectionId}`);
        }
        return poolContext;
    }

    getConnectionInfo(connectionId: string): OracleConnectionInfo {
        const connection = this.oracleConfig.connections.find(c => c.id === connectionId);
        if (!connection) {
            throw new Error(`Oracle connection not found: ${connectionId}`);
        }
        return this.toConnectionInfo(connection);
    }

    getConnectionsInfo(): OracleConnectionInfo[] {
        return this.oracleConfig.connections.map(
            connection => this.toConnectionInfo(connection),
        );
    }

    private toConnectionInfo(connection: OracleConnection): OracleConnectionInfo {
        return {
            id: connection.id,
            description: connection.description,
            connectString: connection.connectString,
            allowedSchemas: connection.allowedSchemas,
        };
    }

    private async getConnection(connectionId: string): Promise<oracledb.Connection> {
        const poolContext = this.getPoolContext(connectionId);
        const connection = await poolContext.pool.getConnection();
        try {
            connection.callTimeout = poolContext.callTimeout;
            return connection;
        } catch (error) {
            try {
                await connection.close();
            } catch (closeError) {
                this.logger.error(`Error releasing Oracle connection: ${connectionId}`, closeError);
            }
            throw error;
        }
    }

    async ping(connectionId: string): Promise<boolean> {
        const connection = await this.getConnection(connectionId);
        try {
            await connection.ping();
            return true;
        } finally {
            await connection.close();
        }
    }

    async executeQuery<T>(connectionId: string, sql: string, binds: oracledb.BindParameters = {}): Promise<T[]> {
        return this.withConnection(connectionId, async connection => {
            const result = await connection.execute<T>(sql, binds, {
                outFormat: oracledb.OUT_FORMAT_OBJECT,
                maxRows: this.oracleConfig.maxRows,
                autoCommit: false,
            });
            return result.rows ?? [];
        });
    }

    async withConnection<T>(connectionId: string, callback: (connection: oracledb.Connection) => Promise<T>): Promise<T> {
        const connection = await this.getConnection(connectionId);
        try {
            return await callback(connection);
        } finally {
            this.releaseConnection(connectionId, connection);
        }
    }

    private releaseConnection(connectionId: string, connection: oracledb.Connection): void {
        try {
            connection.close();
        } finally {
                
        }
    }

    getPoolMetrics(): OraclePoolMetrics[] {
        const metrics: OraclePoolMetrics[] = [];
        for(const [connectionId, poolContext] of this.pools) {
            const pool = poolContext.pool;
            metrics.push({
                connectionId,
                connectionsOpen: pool.connectionsOpen,
                connectionsInUse: pool.connectionsInUse,
                connectionsIdle: pool.connectionsOpen - pool.connectionsInUse,
                poolMin: pool.poolMin,
                poolMax: pool.poolMax,
            });
        }
        return metrics;
    }
}