import { Injectable } from '@nestjs/common';
import type { MysqlMetadataPort } from '../ports/mysql-metadata.port';
import type { MysqlTable } from '../../domain/models/mysql-table.model';

@Injectable()
export class ListTablesUseCase {
    constructor(private readonly metadataPort: MysqlMetadataPort) {}

    async execute(connectionId: string, schema: string): Promise<MysqlTable[]> {
        return this.metadataPort.listTables(connectionId, schema);
    }
}