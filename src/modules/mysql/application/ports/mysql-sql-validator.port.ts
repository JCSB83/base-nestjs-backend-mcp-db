export abstract class MysqlSqlValidatorPort {
    abstract validate(sql: string, engine?: 'mysql' | 'mariadb'): void;
}