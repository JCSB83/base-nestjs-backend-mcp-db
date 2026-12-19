import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListSchemasUseCase } from '@/modules/oracle/application/use-cases/list-schemas.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class OracleListSchemasTool implements McpToolRegister {
    constructor(private readonly listSchemasUseCase: ListSchemasUseCase) {}

    register(server: McpServer): void {
        server.registerTool(
            'oracle_list_schemas',
            {
                title: 'List Oracle schemas',
                description: 'Lists accessible schemas within the specified Oracle connection.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('Oracle connection id'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                },
            },
            async ({ connectionId }) => {
                const schemas = await this.listSchemasUseCase.execute(connectionId);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(schemas),
                        },
                    ],
                };
            },
        );
    }
}