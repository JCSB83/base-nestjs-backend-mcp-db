import { Injectable } from "@nestjs/common";
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';
import { OracleConnectionInfo } from "../../domain/models/oracle-connection-info.model";

@Injectable()
export class ListConnectionsUseCase {
    constructor(private readonly metadataPort: OracleMetadataPort) {}

    async execute(): Promise<OracleConnectionInfo[]> {
        return this.metadataPort.listConnections();
    }
}