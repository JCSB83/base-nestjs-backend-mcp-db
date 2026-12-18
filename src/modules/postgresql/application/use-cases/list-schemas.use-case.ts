import { Injectable } from '@nestjs/common';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';
import type { PostgreSQLSchema } from '../../domain/models/postgresql-schema.model';

@Injectable()
export class ListSchemasUseCase {
    constructor(private readonly metadataPort: PostgreSQLMetadataPort) {}

    async execute(): Promise<PostgreSQLSchema[]> {
        return this.metadataPort.listSchemas();
    }
}