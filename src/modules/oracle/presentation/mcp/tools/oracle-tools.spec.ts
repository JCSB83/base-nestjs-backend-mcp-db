import 'reflect-metadata';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { MCP_TOOL_METADATA } from '@/modules/mcp/infrastructure/decorators/mcp-tool.decorator';
import { OracleDescribeTableTool } from './oracle-describe-table.tool';
import { OracleExecuteQueryTool } from './oracle-execute-query.tool';
import { OracleListConnectionsTool } from './oracle-list-connections.tool';
import { OracleListSchemasTool } from './oracle-list-schemas.tool';
import { OracleListTablesTool } from './oracle-list-tables.tool';

type Response = {
  content: { type: string; text: string }[];
  isError?: boolean;
};
type Options = {
  inputSchema: z.ZodRawShape;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
  };
};
type Handler = (args: Record<string, unknown>) => Promise<Response>;

describe('Oracle MCP tools', () => {
  const cases = [
    {
      name: 'oracle_describe_table',
      Tool: OracleDescribeTableTool,
      fields: ['connectionId', 'schema', 'table'],
      create: (execute: jest.Mock) =>
        new OracleDescribeTableTool({
          execute,
        } as unknown as ConstructorParameters<
          typeof OracleDescribeTableTool
        >[0]),
    },
    {
      name: 'oracle_execute_query',
      Tool: OracleExecuteQueryTool,
      fields: ['connectionId', 'sql'],
      create: (execute: jest.Mock) =>
        new OracleExecuteQueryTool({
          execute,
        } as unknown as ConstructorParameters<
          typeof OracleExecuteQueryTool
        >[0]),
    },
    {
      name: 'oracle_list_connections',
      Tool: OracleListConnectionsTool,
      fields: [],
      create: (execute: jest.Mock) =>
        new OracleListConnectionsTool({
          execute,
        } as unknown as ConstructorParameters<
          typeof OracleListConnectionsTool
        >[0]),
    },
    {
      name: 'oracle_list_schemas',
      Tool: OracleListSchemasTool,
      fields: ['connectionId'],
      create: (execute: jest.Mock) =>
        new OracleListSchemasTool({
          execute,
        } as unknown as ConstructorParameters<typeof OracleListSchemasTool>[0]),
    },
    {
      name: 'oracle_list_tables',
      Tool: OracleListTablesTool,
      fields: ['connectionId', 'schema'],
      create: (execute: jest.Mock) =>
        new OracleListTablesTool({
          execute,
        } as unknown as ConstructorParameters<typeof OracleListTablesTool>[0]),
    },
  ];
  describe.each(cases)('$name', ({ name, Tool, fields, create }) => {
    const execute = jest.fn();
    const registerTool = jest.fn<void, [string, Options, Handler]>();
    let options: Options;
    let handler: Handler;
    const valid: Record<string, unknown> = {
      connectionId: 'connection-a',
      schema: 'app',
      table: 'items',
      sql: 'SELECT 1',
    };
    beforeEach(() => {
      jest.resetAllMocks();
      create(execute).register({ registerTool } as unknown as McpServer);
      [, options, handler] = registerTool.mock.calls[0];
      execute.mockResolvedValue([]);
    });
    it('registers once with discovery metadata and read-only annotations', () => {
      expect(registerTool).toHaveBeenCalledTimes(1);
      expect(registerTool.mock.calls[0][0]).toBe(name);
      expect(Reflect.getMetadata(MCP_TOOL_METADATA, Tool)).toBe(true);
      expect(options.annotations).toEqual(
        expect.objectContaining({
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
        }),
      );
    });
    it('validates required fields and rejects missing, empty and non-string values', () => {
      const schema = z.object(options.inputSchema);
      for (const field of fields) {
        for (const invalid of [undefined, '', 123, null]) {
          expect(schema.safeParse({ ...valid, [field]: invalid }).success).toBe(
            false,
          );
        }
      }
      expect(schema.safeParse(valid).success).toBe(true);
    });
    it('trims identifiers before invoking the use case', async () => {
      const schema = z.object(options.inputSchema);
      const args = schema.parse({
        ...valid,
        connectionId: ' connection-a ',
        schema: ' app ',
        table: ' items ',
      });
      await handler(args);
      const expected = fields.map((field: string) => valid[field]);
      if (name.endsWith('execute_query')) expected.push([]);
      expect(execute).toHaveBeenCalledTimes(1);
      expect(execute).toHaveBeenCalledWith(...expected);
    });
    it('serializes the result as MCP text content', async () => {
      const rows = [{ id: 1 }];
      const result = name.endsWith('execute_query')
        ? { rowCount: 1, rows }
        : rows;
      execute.mockResolvedValue(result);
      const response = await handler(
        z.object(options.inputSchema).parse(valid),
      );
      expect(response.isError).toBeUndefined();
      expect(response.content).toHaveLength(1);
      expect(response.content[0].type).toBe('text');
      expect(JSON.parse(response.content[0].text) as unknown).toEqual(result);
    });
    it('handles use-case errors according to the tool contract', async () => {
      const error = new Error('query unavailable');
      execute.mockRejectedValue(error);
      if (name.endsWith('execute_query')) {
        await expect(handler(valid)).resolves.toEqual({
          isError: true,
          content: [{ type: 'text', text: error.message }],
        });
      } else {
        await expect(handler(valid)).rejects.toBe(error);
      }
    });
  });

  describe('query parameters', () => {
    const execute = jest.fn();
    const registerTool = jest.fn<void, [string, Options, Handler]>();
    let options: Options;
    let handler: Handler;
    beforeEach(() => {
      jest.resetAllMocks();
      new OracleExecuteQueryTool({
        execute,
      } as unknown as ConstructorParameters<
        typeof OracleExecuteQueryTool
      >[0]).register({ registerTool } as unknown as McpServer);
      [, options, handler] = registerTool.mock.calls[0];
      execute.mockResolvedValue({ rowCount: 0, rows: [] });
    });
    it('forwards all supported parameter types', async () => {
      const parameters = ['text', 2, false, null];
      const args = z
        .object(options.inputSchema)
        .parse({ connectionId: 'a', sql: 'SELECT 1', parameters });
      await handler(args);
      expect(execute).toHaveBeenCalledWith('a', 'SELECT 1', parameters);
    });
    it.each([[{}], [[]], [undefined]])(
      'rejects unsupported parameter values: %j',
      (value) => {
        expect(
          z.object(options.inputSchema).safeParse({
            connectionId: 'a',
            sql: 'SELECT 1',
            parameters: [value],
          }).success,
        ).toBe(false);
      },
    );
    it('returns a safe fallback for non-Error rejections', async () => {
      execute.mockRejectedValue('private diagnostic');
      await expect(
        handler({ connectionId: 'a', sql: 'SELECT 1' }),
      ).resolves.toEqual({
        isError: true,
        content: [{ type: 'text', text: 'Unknown Oracle query error' }],
      });
    });
    it.failing(
      'does not expose sensitive database error details [MCP-01]',
      async () => {
        execute.mockRejectedValue(
          new Error('connection failed password=secret'),
        );
        const response = await handler({ connectionId: 'a', sql: 'SELECT 1' });
        expect(JSON.stringify(response)).not.toContain('secret');
      },
    );
  });
});
