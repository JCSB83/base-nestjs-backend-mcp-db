export interface OracleConnectionInfo {
    id: string;
    description: string;
    connectString: string;
    allowedSchemas?: string[];
}