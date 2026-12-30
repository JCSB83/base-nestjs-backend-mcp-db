export interface MysqlPoolMetrics {
    connectionId: string;
    connectionsInUse: number;
    connectionsPending: number;
    poolMax: number;
}