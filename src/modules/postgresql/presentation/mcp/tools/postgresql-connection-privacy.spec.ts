import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { PostgreSQLListConnectionsTool } from './postgresql-list-connections.tool';
import { ListConnectionsUseCase } from '../../../application/use-cases/list-connections.use-case';
import { PostgreSQLMetadataAdapter } from '../../../infrastructure/adapters/postgresql-metadata.adapter';
import { PostgreSQLService } from '../../../infrastructure/database/postgresql.service';
import type { PostgreSQLConfig } from '../../../postgresql.config';

jest.mock('../../../postgresql.config', () => ({ PostgreSQLConfig: class {} }));
jest.mock('pg', () => ({ Pool: jest.fn() }));

describe('PostgreSQL public connection catalogue', () => {
  it('removes credentials across the service, adapter, use case and MCP response', async () => {
    const config = {
      connections: [
        {
          id: 'reporting',
          description: 'Reporting',
          host: 'localhost',
          port: 5432,
          database: 'reports',
          user: 'sensitive-user',
          password: 'sensitive-password',
        },
      ],
    } as PostgreSQLConfig;
    const database = new PostgreSQLService(config);
    const tool = new PostgreSQLListConnectionsTool(
      new ListConnectionsUseCase(new PostgreSQLMetadataAdapter(database)),
    );
    type Result = { content: { type: string; text: string }[] };
    const registerTool = jest.fn<
      void,
      [string, unknown, () => Promise<Result>]
    >();
    tool.register({ registerTool } as unknown as McpServer);

    const response = await registerTool.mock.calls[0][2]();

    expect(response.content[0].type).toBe('text');
    expect(JSON.parse(response.content[0].text) as unknown).toEqual([
      {
        id: 'reporting',
        description: 'Reporting',
        host: 'localhost',
        port: 5432,
        database: 'reports',
      },
    ]);
    expect(JSON.stringify(response)).not.toMatch(
      /sensitive-user|sensitive-password|password/,
    );
  });
});
