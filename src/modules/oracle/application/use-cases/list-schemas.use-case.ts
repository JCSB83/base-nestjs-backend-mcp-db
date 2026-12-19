import type { OracleMetadataPort } from '../ports/oracle-metadata.port';
import type { OracleSchema } from '../../domain/models/oracle-schema.model';
import { Injectable } from '@nestjs/common';

@Injectable()
export class ListSchemasUseCase {
    constructor(private readonly metadataPort: OracleMetadataPort) {}

    async execute(connectionId: string): Promise<OracleSchema[]> {
        return this.metadataPort.listSchemas(connectionId);
    }
}