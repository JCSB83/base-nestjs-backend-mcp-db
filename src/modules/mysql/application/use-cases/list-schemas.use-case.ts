import { Injectable } from '@nestjs/common';
import type { MysqlMetadataPort } from '../ports/mysql-metadata.port';
import type { MysqlSchema } from '../../domain/models/mysql-schema.model';

@Injectable()
export class ListSchemasUseCase {
    constructor(private readonly metadataPort: MysqlMetadataPort) {}

    async execute(connectionId: string): Promise<MysqlSchema[]> {
        return this.metadataPort.listSchemas(connectionId);
    }
}