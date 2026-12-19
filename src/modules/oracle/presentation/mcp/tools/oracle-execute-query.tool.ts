import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { ExecuteQueryUseCase } from '@/modules/oracle/application/use-cases/execute-query.use-case';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class OracleExecuteQueryTool implements McpToolRegister {
    constructor(private readonly executeQueryUseCase: ExecuteQueryUseCase) {}

    register(server: McpServer): void {
        server.registerTool(
            'oracle_execute_query',
            {
                title: 'Execute Oracle Query',
                description: 'Executes a single read-only SELECT query against the specified Oracle connection. Supports positional bind parameters using :1, :2, etc. Results are subject to configured row limits and execution timeouts.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('Oracle connection id'),
                    sql: z.string()
                        .min(1)
                        .describe('Oracle SELECT statement'),
                    parameters: z.array(
                        z.union([
                            z.string(),
                            z.number(),
                            z.boolean(),
                            z.null(),
                        ]),
                    )
                        .optional()
                        .describe('Oracle bind parameter values'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ connectionId, sql, parameters }) => {
                try {
                    const result = await this.executeQueryUseCase.execute(connectionId, sql, parameters ?? []);
                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify(result, null, 2),
                            },
                        ],
                    };
                } catch (error: unknown) {
                    return {
                        isError: true,
                        content: [
                            {
                                type: 'text',
                                text:
                                    error instanceof Error
                                        ? error.message
                                        : 'Unknown Oracle query error',
                            },
                        ],
                    };
                }
            },
        );
    }
}