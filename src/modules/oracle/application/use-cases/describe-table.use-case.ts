import type { OracleMetadataPort } from '../ports/oracle-metadata.port';
import type { OracleColumn } from '../../domain/models/oracle-column.model';
import { Injectable } from '@nestjs/common';

@Injectable()
export class DescribeTableUseCase {
    constructor(private readonly metadataPort: OracleMetadataPort) {}

    async execute(connectionId: string, schema: string, table: string): Promise<OracleColumn[]> {
        return this.metadataPort.describeTable(connectionId, schema, table);
    }
}