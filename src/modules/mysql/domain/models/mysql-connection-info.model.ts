export interface MysqlConnectionInfo {
    id: string;
    engine: 'mysql' | 'mariadb';
    description: string;
    host: string;
    port: number;
    database: string;
    allowedSchemas?: string[];
}