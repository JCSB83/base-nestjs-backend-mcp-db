import { PostgreSQLConnectionInfo } from "./postgresql-connection-info.model";

export interface PostgreSQLConnection extends PostgreSQLConnectionInfo {
    user: string;
    password: string;
    ssl: boolean;
    min: number; //Mínimo de conexiones retenidas
    max: number; //Máximo de conexiones
    idleTimeoutMillis: number; //Inactividad de conexiones
    connectionTimeoutMillis: number; //Espera para obtener una conexión
    statement_timeout: number; //Tiempo máximo de ejecución de una sentencia
    application_name: string; //Identificación de la aplicación   
}