import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListTablesUseCase } from '@/modules/oracle/application/use-cases/list-tables.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class OracleListTablesTool implements McpToolRegister {
    
    constructor(private readonly listTablesUseCase: ListTablesUseCase) {}

    register(server: McpServer): void {
        server.registerTool(
            'oracle_list_tables',
            {
                title: 'List Oracle tables',
                description: 'Lists accessible tables within the specified Oracle connection and schema.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('Oracle connection id'),
                    schema: z.string().trim().min(1).describe('Oracle schema name'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                },
            },
            async ({ connectionId, schema }) => {
                const tables = await this.listTablesUseCase.execute(connectionId, schema);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(tables),
                        },
                    ],
                };
            },
        );
    }
}