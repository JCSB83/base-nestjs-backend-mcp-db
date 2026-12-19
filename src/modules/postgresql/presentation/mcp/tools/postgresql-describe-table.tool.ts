import { Injectable } from '@nestjs/common';
import { McpTool } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { McpToolRegister } from '@/modules/mcp/infrastructure/contracts/mcp-tool.port';
import { DescribeTableUseCase } from '../../../application/use-cases/describe-table.use-case';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

@Injectable()
@McpTool()
export class PostgreSQLDescribeTableTool implements McpToolRegister {
    constructor(
        private readonly describeTableUseCase: DescribeTableUseCase,
    ) {}

    register(server: McpServer): void {
        server.registerTool(
            'postgresql_describe_table',
            {
                title: 'Describe PostgreSQL table',
                description: 'Returns the column definitions of a PostgreSQL table, including column names, data types, nullability, default values, precision, identity and generated columns. Use this tool to understand the table structure before executing queries.',
                inputSchema: {
                    connectionId: z.string().trim().min(1).describe('PostgreSQL connection id'),
                    schema: z.string().trim().min(1).describe('PostgreSQL schema name'),
                    table: z.string().trim().min(1).describe('PostgreSQL table name'),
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