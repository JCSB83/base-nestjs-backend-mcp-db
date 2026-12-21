export class OracleSchemaNotAllowedException extends Error {
    constructor(schema: string) {
        super(`Oracle schema is not allowed: ${schema}`);
        this.name = 'OracleSchemaNotAllowedException';
    }
}