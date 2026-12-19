import { Logger } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { McpDiscoveryService } from './mcp-discovery.service';
import { McpTool } from '../decorators/mcp-tool.decorator';

describe('McpDiscoveryService', () => {
  @McpTool()
  class ValidTool {
    register = jest.fn();
  }
  @McpTool()
  class InvalidTool {}
  class OrdinaryProvider {}
  const getProviders = jest.fn();
  const discovery = new McpDiscoveryService(
    { getProviders } as unknown as DiscoveryService,
    new Reflector(),
  );
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());
  it('discovers decorated tools and skips absent or unrelated providers', () => {
    const tool = new ValidTool();
    getProviders.mockReturnValue([
      { metatype: undefined, instance: {} },
      { metatype: ValidTool, instance: undefined },
      { metatype: OrdinaryProvider, instance: new OrdinaryProvider() },
      { metatype: ValidTool, instance: tool },
    ]);
    expect(discovery.discoverTools()).toEqual([tool]);
    expect(tool.register).not.toHaveBeenCalled();
  });
  it('rejects decorated providers without a register method', () => {
    getProviders.mockReturnValue([
      { metatype: InvalidTool, instance: new InvalidTool() },
    ]);
    expect(() => discovery.discoverTools()).toThrow(
      'Invalid MCP tool: InvalidTool',
    );
  });
  it('returns an empty list when no providers are available', () => {
    getProviders.mockReturnValue([]);
    expect(discovery.discoverTools()).toEqual([]);
  });
});
