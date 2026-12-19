import { Injectable } from '@nestjs/common';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';
import type { PostgreSQLColumn } from '../../domain/models/postgresql-column.model';

@Injectable()
export class DescribeTableUseCase {
    constructor(private readonly metadataPort: PostgreSQLMetadataPort) {}

    async execute(connectionId: string, schema: string, table: string): Promise<PostgreSQLColumn[]> {
        return this.metadataPort.describeTable(connectionId, schema, table);
    }
}