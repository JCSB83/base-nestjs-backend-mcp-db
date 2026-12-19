import { Injectable } from '@nestjs/common';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';
import { PostgreSQLConnectionInfo } from '../../domain/models/postgresql-connection-info.model';

@Injectable()
export class ListConnectionsUseCase {
    constructor(private readonly metadataPort: PostgreSQLMetadataPort) {}

    async execute(): Promise<PostgreSQLConnectionInfo[]> {
        return this.metadataPort.listConnections();
    }
}