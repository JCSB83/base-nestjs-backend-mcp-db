export abstract class OracleSqlValidatorPort {
    abstract validate(sql: string): void;
}