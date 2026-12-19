import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListConnectionsUseCase } from '@/modules/postgresql/application/use-cases/list-connections.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

@Injectable()
@McpTool()
export class PostgreSQLListConnectionsTool implements McpToolRegister {
    constructor(
        private readonly listConnectionsUseCase: ListConnectionsUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'postgresql_list_connections',
            {
                title: 'List PostgreSQL connections',
                description: 'Lists available PostgreSQL connections, including their identifiers, descriptions, hosts, ports and database names. Use this tool to discover valid connection IDs before performing database operations.',
                inputSchema: {},
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async () => {
                const connections = await this.listConnectionsUseCase.execute();
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(connections, null, 2),
                        },
                    ],
                };
            },
        );
    }
}