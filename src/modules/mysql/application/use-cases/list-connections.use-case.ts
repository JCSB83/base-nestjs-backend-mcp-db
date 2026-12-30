import { Injectable } from '@nestjs/common';
import { MysqlMetadataPort } from '../ports/mysql-metadata.port';
import { PostgreSQLConnectionInfo } from '@/modules/postgresql/domain/models/postgresql-connection-info.model';

@Injectable()
export class ListConnectionsUseCase {
    constructor(private readonly metadataPort: MysqlMetadataPort) {}

    async execute(): Promise<PostgreSQLConnectionInfo[]> {
        return this.metadataPort.listConnections();
    }
}