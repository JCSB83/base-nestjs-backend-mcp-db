import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { ExecuteQueryUseCase } from '../../../application/use-cases/execute-query.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class PostgreSQLExecuteQueryTool implements McpToolRegister {
    constructor(
        private readonly executeQueryUseCase: ExecuteQueryUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'postgresql_execute_query',
            {
                title: 'Execute PostgreSQL query',
                description:
                    'Executes a single read-only SELECT query against PostgreSQL. ' +
                    'Supports parameterized queries using $1, $2, etc. ' +
                    'Results are limited by the server configuration.',
                inputSchema: {
                    sql: z.string()
                        .trim()
                        .min(1)
                        .describe('PostgreSQL SELECT statement'),
                    parameters: z.array(
                        z.union([
                            z.string(),
                            z.number(),
                            z.boolean(),
                            z.null(),
                        ]),
                    )
                        .optional()
                        .describe('SQL parameter values'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ sql, parameters }) => {
                const rows = await this.executeQueryUseCase.execute(sql, parameters ?? []);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify({ rowCount: rows.length, rows }, null, 2),
                        },
                    ],
                };
            },
        );
    }
}