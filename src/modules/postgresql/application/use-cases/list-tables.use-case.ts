import { Injectable } from '@nestjs/common';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';
import type { PostgreSQLTable } from '../../domain/models/postgresql-table.model';

@Injectable()
export class ListTablesUseCase {
    constructor(private readonly metadataPort: PostgreSQLMetadataPort) {}

    async execute(connectionId: string, schema: string): Promise<PostgreSQLTable[]> {
        return this.metadataPort.listTables(connectionId, schema);
    }
}