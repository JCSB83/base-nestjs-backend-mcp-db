import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { DescribeTableUseCase } from '@/modules/oracle/application/use-cases/describe-table.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class OracleDescribeTableTool implements McpToolRegister {
    constructor(private readonly describeTableUseCase: DescribeTableUseCase) {}

    register(server: McpServer): void {
        server.registerTool(
            'oracle_describe_table',
            {
                title: 'Describe Oracle table',
                description: 'Returns the column definitions of an Oracle table, including column names, data types and nullability. Use this tool to understand the table structure before executing queries.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('Oracle connection id'),
                    schema: z.string().trim().min(1).describe('Oracle schema name'),
                    table: z.string().trim().min(1).describe('Oracle table name'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                },
            },
            async ({ connectionId, schema, table }) => {
                const columns = await this.describeTableUseCase.execute(connectionId, schema, table);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(columns),
                        },
                    ],
                };
            },
        );
    }
}