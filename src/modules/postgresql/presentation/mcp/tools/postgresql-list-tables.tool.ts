import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListTablesUseCase } from '../../../application/use-cases/list-tables.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class PostgreSQLListTablesTool implements McpToolRegister {
    constructor(
        private readonly listTablesUseCase: ListTablesUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'postgresql_list_tables',
            {
                title: 'List PostgreSQL tables',
                description:
                    'Lists accessible tables and views within a PostgreSQL schema, ' +
                    'including their names and types.',
                inputSchema: {
                    schema: z.string()
                        .trim()
                        .min(1)
                        .describe('PostgreSQL schema name'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ schema }) => {
                const tables = await this.listTablesUseCase.execute(schema);

                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(tables, null, 2),
                        },
                    ],
                };
            },
        );
    }
}