import { OracleConnectionInfo } from "./oracle-connection-info.model";

export interface OracleConnection extends OracleConnectionInfo {
    user: string;
    password: string;
    poolMin: number;
    poolMax: number;
    poolIncrement: number;
    poolTimeout: number;
    queryTimeout: number;
}