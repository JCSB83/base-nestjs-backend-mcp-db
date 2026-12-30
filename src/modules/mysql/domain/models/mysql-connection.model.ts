import { MysqlConnectionInfo } from "./mysql-connection-info.model";

export interface MysqlConnection extends MysqlConnectionInfo {
    user: string;
    password: string;
    connectionLimit: number;
    maxIdle: number;
    idleTimeout: number;
    connectTimeout: number;
    waitForConnections: boolean;
    queueLimit: number;
}