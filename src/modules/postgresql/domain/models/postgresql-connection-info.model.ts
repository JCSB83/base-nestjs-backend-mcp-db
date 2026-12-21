export interface PostgreSQLConnectionInfo {
    id: string;
    description: string;
    host: string;
    port: number;
    database: string;
    allowedSchemas?: string[];
}