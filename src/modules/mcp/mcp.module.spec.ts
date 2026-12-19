import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { McpModule } from './mcp.module';
import { McpServerService } from './infrastructure/services/mcp-server.service';
import { McpDiscoveryService } from './infrastructure/services/mcp-discovery.service';
import { McpController } from './presentation/controllers/mcp.controller';

jest.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: jest.fn(),
}));
jest.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', () => ({
  StreamableHTTPServerTransport: jest.fn(),
}));

describe('McpModule', () => {
  afterEach(() => jest.restoreAllMocks());
  it('provides discovery, server and controller dependencies', async () => {
    const module = await Test.createTestingModule({
      imports: [McpModule],
    }).compile();
    try {
      expect(module.get(McpServerService)).toBeInstanceOf(McpServerService);
      expect(module.get(McpDiscoveryService)).toBeInstanceOf(
        McpDiscoveryService,
      );
      expect(module.get(McpController)).toBeInstanceOf(McpController);
      const log = jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
      module.get(McpModule).onModuleInit();
      expect(log).toHaveBeenCalledWith('McpModule initialized');
    } finally {
      await module.close();
    }
  });
});
