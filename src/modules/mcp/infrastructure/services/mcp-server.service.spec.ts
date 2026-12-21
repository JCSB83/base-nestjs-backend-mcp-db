import { Logger } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { McpServerService } from './mcp-server.service';
import type { McpDiscoveryService } from './mcp-discovery.service';

jest.mock('@modelcontextprotocol/sdk/server/mcp.js', () => ({
  McpServer: jest.fn(),
}));

describe('McpServerService', () => {
  const discoverTools = jest.fn();
  let service: McpServerService;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    service = new McpServerService({
      discoverTools,
    } as unknown as McpDiscoveryService);
  });
  afterEach(() => jest.restoreAllMocks());
  it('discovers once at bootstrap and registers every tool on each fresh server', () => {
    const first = { register: jest.fn() };
    const second = { register: jest.fn() };
    discoverTools.mockReturnValue([first, second]);
    service.onApplicationBootstrap();
    const serverA = service.createServer();
    const serverB = service.createServer();

    expect(discoverTools).toHaveBeenCalledTimes(1);
    expect(McpServer).toHaveBeenCalledWith({
      name: 'base-nestjs-backend-mcp-db',
      version: '1.0.0',
    });
    expect(serverA).not.toBe(serverB);
    for (const tool of [first, second]) {
      expect(tool.register.mock.calls).toEqual([[serverA], [serverB]]);
    }
  });
  it('creates a server before discovery without registering tools', () => {
    expect(service.createServer()).toBeDefined();
    expect(discoverTools).not.toHaveBeenCalled();
  });
  it('propagates discovery and registration failures', () => {
    const error = new Error('discovery failed');
    discoverTools.mockImplementationOnce(() => {
      throw error;
    });
    expect(() => service.onApplicationBootstrap()).toThrow(error);
    discoverTools.mockReturnValue([
      {
        register: () => {
          throw error;
        },
      },
    ]);
    service.onApplicationBootstrap();
    expect(() => service.createServer()).toThrow(error);
  });
});
