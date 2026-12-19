import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListConnectionsUseCase } from '@/modules/oracle/application/use-cases/list-connections.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

@Injectable()
@McpTool()
export class OracleListConnectionsTool implements McpToolRegister {
    constructor(private readonly listConnectionsUseCase: ListConnectionsUseCase) {}

    register(server: McpServer): void {
        server.registerTool(
            'oracle_list_connections',
            {
                title: 'List Oracle tables',
                description: 'Lists available Oracle connections, including their identifiers, descriptions and connection strings. Use this tool to discover valid connection IDs before performing database operations.',
                inputSchema: {},
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                },
            },
            async () => {
                const connections = await this.listConnectionsUseCase.execute();
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(connections),
                        },
                    ],
                };
            },
        );
    }
}