export abstract class PostgreSQLQueryPort {
    abstract executeQuery(sql: string, parameters?: readonly unknown[]): Promise<Record<string, unknown>[]>;
}