import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { OracleListConnectionsTool } from './oracle-list-connections.tool';
import { ListConnectionsUseCase } from '../../../application/use-cases/list-connections.use-case';
import { OracleMetadataAdapter } from '../../../infrastructure/adapters/oracle-metadata.adapter';
import { OracleService } from '../../../infrastructure/database/oracle.service';
import type { OracleConfig } from '../../../oracle.config';

jest.mock('../../../oracle.config', () => ({ OracleConfig: class {} }));
jest.mock('oracledb', () => ({ createPool: jest.fn() }));

describe('Oracle public connection catalogue', () => {
  it('removes credentials across the service, adapter, use case and MCP response', async () => {
    const config = {
      connections: [
        {
          id: 'reporting',
          description: 'Reporting',
          connectString: 'localhost/service',
          user: 'sensitive-user',
          password: 'sensitive-password',
        },
      ],
    } as OracleConfig;
    const database = new OracleService(config);
    const tool = new OracleListConnectionsTool(
      new ListConnectionsUseCase(new OracleMetadataAdapter(database)),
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
        connectString: 'localhost/service',
      },
    ]);
    expect(JSON.stringify(response)).not.toMatch(
      /sensitive-user|sensitive-password|password/,
    );
  });
});
