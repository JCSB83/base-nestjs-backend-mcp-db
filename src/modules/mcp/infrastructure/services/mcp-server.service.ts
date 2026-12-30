import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpDiscoveryService } from './mcp-discovery.service';
import type { McpToolRegister } from '../contracts/mcp-tool.port';

@Injectable()
export class McpServerService implements OnApplicationBootstrap {
    private readonly logger = new Logger(McpServerService.name);
    private tools: McpToolRegister[] = [];

    constructor(private readonly discoveryService: McpDiscoveryService) {}

    onApplicationBootstrap(): void {
        this.tools = this.discoveryService.discoverTools();
        this.logger.log(
            `${this.tools.length} MCP tools discovered`,
        );
    }

    createServer(): McpServer {
        const server = new McpServer({
            name: 'base-nestjs-backend-mcp-db',
            version: '1.0.0',
        });
        for (const tool of this.tools) {
            tool.register(server);
        }
        return server;
    }
}