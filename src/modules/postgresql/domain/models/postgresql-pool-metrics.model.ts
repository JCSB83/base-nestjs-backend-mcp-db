export interface PostgreSQLPoolMetrics {
    connectionId: string;
    connectionsOpen: number;
    connectionsInUse: number;
    connectionsIdle: number;
    connectionsWaiting: number;
    poolMin: number;
    poolMax: number;
}