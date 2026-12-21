export class PostgreSQLSchemaNotAllowedException extends Error {
    constructor(schema: string) {
        super(`PostgreSQL schema is not allowed: ${schema}`);
        this.name = 'PostgreSQLSchemaNotAllowedException';
    }
}