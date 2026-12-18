import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ListSchemasUseCase } from '../../../application/use-cases/list-schemas.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

@Injectable()
@McpTool()
export class PostgreSQLListSchemasTool implements McpToolRegister {
    constructor(
        private readonly listSchemasUseCase: ListSchemasUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'postgresql_list_schemas',
            {
                title: 'List PostgreSQL schemas',
                description:
                    'Lists accessible PostgreSQL schemas, ' +
                    'including their names and owners.',
                inputSchema: {},
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async () => {
                const schemas = await this.listSchemasUseCase.execute();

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