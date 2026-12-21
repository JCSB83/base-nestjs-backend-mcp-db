export interface OraclePoolMetrics {
    connectionId: string;
    connectionsOpen: number;
    connectionsInUse: number;
    connectionsIdle: number;
    poolMin: number;
    poolMax: number;
}