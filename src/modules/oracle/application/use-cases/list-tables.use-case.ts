import { Injectable } from "@nestjs/common";
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';

@Injectable()
export class ListTablesUseCase {
    constructor(private readonly metadataPort: OracleMetadataPort) {}

    execute(connectionId: string, schema: string) {
        return this.metadataPort.listTables(connectionId, schema);
    }
}