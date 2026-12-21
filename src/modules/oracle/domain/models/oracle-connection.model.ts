import { OracleConnectionInfo } from "./oracle-connection-info.model";

export interface OracleConnection extends OracleConnectionInfo {
    user: string;
    password: string;
    poolMin: number; //Mínimo de conexiones
    poolMax: number; //Máximo de conexiones
    poolIncrement: number; //Incremento del pool
    poolTimeout: number; //Tiempo de inactividad antes de reducir el pool
    queueTimeout: number; //Tiempo máximo esperando una conexión
    queueMax: number; //Máximo de solicitudes en espera
    callTimeout: number; //Duración máxima de un round-trip
}