export abstract class MysqlQueryPort {
    abstract executeQuery(connectionId: string, sql: string, parameters?: readonly unknown[]): Promise<Record<string, unknown>[]>;
}