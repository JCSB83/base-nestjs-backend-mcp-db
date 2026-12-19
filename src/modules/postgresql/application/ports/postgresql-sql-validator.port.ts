export abstract class PostgresqlSqlValidatorPort {
    abstract validate(sql: string): void;
}