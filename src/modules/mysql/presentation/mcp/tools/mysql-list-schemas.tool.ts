import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListSchemasUseCase } from '../../../application/use-cases/list-schemas.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class MysqlListSchemasTool implements McpToolRegister {
    constructor(
        private readonly listSchemasUseCase: ListSchemasUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'mysql_list_schemas',
            {
                title: 'List MySQL schemas',
                description: 'Lists accessible schemas within the specified MySQL connection, including schema names and owners.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('MySQL connection id')
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ connectionId }) => {
                const schemas = await this.listSchemasUseCase.execute(connectionId);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(schemas, null, 2),
                        },
                    ],
                };
            },
        );
    }
}