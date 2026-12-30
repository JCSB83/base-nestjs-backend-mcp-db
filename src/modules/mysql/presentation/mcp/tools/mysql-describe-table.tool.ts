import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { DescribeTableUseCase } from '../../../application/use-cases/describe-table.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class MysqlDescribeTableTool implements McpToolRegister {
    constructor(
        private readonly describeTableUseCase: DescribeTableUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'mysql_describe_table',
            {
                title: 'Describe MySQL table',
                description: 'Returns the column definitions of a MySQL table, including column names, data types, nullability, default values, precision, identity and generated columns. Use this tool to understand the table structure before executing queries.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('MySQL connection id'),
                    schema: z.string().trim().min(1).describe('MySQL schema name'),
                    table: z.string().trim().min(1).describe('MySQL table name'),
                },
                annotations: {
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: true,
                    openWorldHint: false,
                },
            },
            async ({ connectionId, schema, table }) => {
                const columns = await this.describeTableUseCase.execute(connectionId, schema, table);
                return {
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify(columns, null, 2),
                        },
                    ],
                };
            },
        );
    }
}