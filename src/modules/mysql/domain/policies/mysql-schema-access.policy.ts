import { MysqlSchemaNotAllowedException } from "../exceptions/mysql-schema-not-allowed.exception";

export class MysqlSchemaAccessPolicy {
    private readonly allowedSchemas: ReadonlySet<string>;

    constructor(allowedSchemas: readonly string[]) {
        this.allowedSchemas = new Set(
            allowedSchemas.map(schema => schema.trim()),
        );
    }

    isAllowed(schema: string): boolean {
        return this.allowedSchemas.has(schema.trim());
    }

    assertAllowed(schema: string): void {
        if (!this.isAllowed(schema)) {
            throw new Error(`MySQL schema not allowed: ${schema}`);
        }
    }
}