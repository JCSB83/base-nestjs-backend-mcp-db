import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleConfig } from '../../oracle.config';
import { OracleConnection } from '../../domain/models/oracle-connection.model';
import { OracleConnectionInfo } from '../../domain/models/oracle-connection-info.model';

interface OraclePoolContext {
    pool: oracledb.Pool;
    queryTimeout: number;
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
            poolTimeout: connection.poolTimeout
        });
        this.pools.set(connection.id, {
            pool,
            queryTimeout: connection.queryTimeout
        });
        this.logger.log(`Oracle pool initialized: ${connection.id}`);
    }

    getPoolContext(connectionId: string): OraclePoolContext {
        const poolContext = this.pools.get(connectionId);
        if (!poolContext) {
            throw new Error(`Oracle connection not found: ${connectionId}`);
        }
        return poolContext;
    }

    getConnections(): OracleConnectionInfo[] {
        return this.oracleConfig.connections.map(
            connection => this.toConnectionInfo(connection),
        );
    }

    private toConnectionInfo(connection: OracleConnection): OracleConnectionInfo {
        return {
            id: connection.id,
            description: connection.description,
            connectString: connection.connectString,
        };
    }

    async getConnection(connectionId: string): Promise<oracledb.Connection> {
        const poolContext = this.getPoolContext(connectionId);
        const connection = await poolContext.pool.getConnection();
        connection.callTimeout = poolContext.queryTimeout;
        return connection;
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
        const connection = await this.getConnection(connectionId);
        try {
            const result = await connection.execute<T>(sql, binds, {
                outFormat: oracledb.OUT_FORMAT_OBJECT,
                maxRows: this.oracleConfig.maxRows,
                autoCommit: false,
            });
            return result.rows ?? [];
        } finally {
            await connection.close();
        }
    }
}