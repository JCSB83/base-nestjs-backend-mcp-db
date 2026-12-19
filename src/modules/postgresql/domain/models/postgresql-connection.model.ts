import { PostgreSQLConnectionInfo } from "./postgresql-connection-info.model";

export interface PostgreSQLConnection extends PostgreSQLConnectionInfo {
    user: string;
    password: string;
    ssl: boolean;
    min: number;
    max: number;
    idleTimeoutMillis: number;
    connectionTimeoutMillis: number;
    statement_timeout: number;
    application_name: string;    
}