export class MysqlSchemaNotAllowedException extends Error {
    constructor(schema: string) {
        super(`MySQL schema is not allowed: ${schema}`);
        this.name = 'MysqlSchemaNotAllowedException';
    }
}