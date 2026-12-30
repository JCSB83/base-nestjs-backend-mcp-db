import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { MysqlDescribeTableTool } from './mysql-describe-table.tool';

describe('MysqlDescribeTableTool', () => {
  const execute = jest.fn();
  type Options = {
    inputSchema: z.ZodRawShape;
    annotations: Record<string, boolean>;
  };
  type Result = { content: { type: string; text: string }[] };
  const registerTool = jest.fn<
    void,
    [string, Options, (args: Record<string, unknown>) => Promise<Result>]
  >();
  let options: Options;
  let handler: (args: Record<string, unknown>) => Promise<Result>;
  const valid = {
    connectionId: 'db',
    schema: 'app',
    table: 'items',
    sql: 'SELECT 1',
  };
  beforeEach(() => {
    jest.resetAllMocks();
    new MysqlDescribeTableTool({ execute } as unknown as ConstructorParameters<
      typeof MysqlDescribeTableTool
    >[0]).register({ registerTool } as unknown as McpServer);
    [, options, handler] = registerTool.mock.calls[0];
    execute.mockResolvedValue([]);
  });
  it('registers a read-only tool with the expected name', () => {
    expect(registerTool).toHaveBeenCalledTimes(1);
    expect(registerTool.mock.calls[0][0]).toBe('mysql_describe_table');
    expect(options.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });
  });
  it('validates inputs and forwards trimmed arguments', async () => {
    const schema = z.object(options.inputSchema);
    for (const field of ['connectionId', 'schema', 'table']) {
      for (const invalid of [undefined, null, '', '   ', 123]) {
        expect(schema.safeParse({ ...valid, [field]: invalid }).success).toBe(
          false,
        );
      }
    }
    const args = schema.parse({
      ...valid,
      connectionId: ' db ',
      schema: ' app ',
      table: ' items ',
    });
    await handler(args);
    expect(execute).toHaveBeenCalledWith(
      valid.connectionId,
      valid.schema,
      valid.table,
    );
  });
  it('serializes nonempty and empty results', async () => {
    for (const rows of [[{ id: 1 }], []]) {
      execute.mockResolvedValue(rows);
      await expect(handler(valid)).resolves.toEqual({
        content: [{ type: 'text', text: JSON.stringify(rows, null, 2) }],
      });
    }
  });
  it('propagates use-case errors', async () => {
    const error = new Error('unavailable');
    execute.mockRejectedValue(error);
    await expect(handler(valid)).rejects.toBe(error);
  });
});
