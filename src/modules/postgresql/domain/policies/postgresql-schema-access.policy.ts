import { PostgreSQLSchemaNotAllowedException } from "../exceptions/postgresql-schema-not-allowed.exception";

export class PostgreSQLSchemaAccessPolicy {
    private readonly allowedSchemas: ReadonlySet<string>;

    constructor(allowedSchemas: readonly string[]) {
        this.allowedSchemas = new Set(
            allowedSchemas.map(schema => schema.toUpperCase()),
        );
    }

    isAllowed(schema: string): boolean {
        return this.allowedSchemas.has(schema.toUpperCase());
    }

    assertAllowed(schema: string): void {
        if (!this.isAllowed(schema)) {
            throw new PostgreSQLSchemaNotAllowedException(schema);
        }
    }
}