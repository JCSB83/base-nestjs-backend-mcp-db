import { Injectable } from '@nestjs/common';
import type { MysqlMetadataPort } from '../ports/mysql-metadata.port';
import { MysqlColumn } from '../../domain/models/mysql-column.model';

@Injectable()
export class DescribeTableUseCase {
    constructor(private readonly metadataPort: MysqlMetadataPort) {}

    async execute(connectionId: string, schema: string, table: string): Promise<MysqlColumn[]> {
        return this.metadataPort.describeTable(connectionId, schema, table);
    }
}