import { OracleSchemaNotAllowedException } from "../exceptions/oracle-schema-not-allowed.exception";

export class OracleSchemaAccessPolicy {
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
            throw new OracleSchemaNotAllowedException(schema);
        }
    }
}