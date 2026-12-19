import { Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpController } from './mcp.controller';
import type { McpServerService } from '../../infrastructure/services/mcp-server.service';

jest.mock('@modelcontextprotocol/sdk/server/streamableHttp.js', () => ({
  StreamableHTTPServerTransport: jest.fn(),
}));
jest.mock('../../infrastructure/services/mcp-server.service', () => ({
  McpServerService: class {},
}));

describe('McpController', () => {
  const transport = { handleRequest: jest.fn() };
  const server = { connect: jest.fn(), close: jest.fn() };
  const createServer = jest.fn();
  const controller = new McpController({
    createServer,
  } as unknown as McpServerService);
  const request = {
    body: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
  } as Request;
  const response = {
    once: jest.fn<void, [string, () => void]>(),
    status: jest.fn(),
    json: jest.fn<void, [unknown]>(),
    end: jest.fn(),
    setHeader: jest.fn(),
    headersSent: false,
    writableEnded: false,
  };
  let errorLog: jest.SpyInstance;
  beforeEach(() => {
    jest.resetAllMocks();
    errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    createServer.mockReturnValue(server);
    jest
      .mocked(StreamableHTTPServerTransport)
      .mockReturnValue(transport as unknown as StreamableHTTPServerTransport);
    server.connect.mockResolvedValue(undefined);
    server.close.mockResolvedValue(undefined);
    transport.handleRequest.mockResolvedValue(undefined);
    response.status.mockReturnValue(response);
    response.setHeader.mockReturnValue(response);
    response.headersSent = false;
    response.writableEnded = false;
  });
  afterEach(() => jest.restoreAllMocks());
  it('connects a stateless transport and forwards the request body', async () => {
    await controller.handlePost(request, response as unknown as Response);
    expect(StreamableHTTPServerTransport).toHaveBeenCalledWith({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    expect(server.connect).toHaveBeenCalledWith(transport);
    expect(transport.handleRequest).toHaveBeenCalledWith(
      request,
      response,
      request.body,
    );
    expect(server.connect.mock.invocationCallOrder[0]).toBeLessThan(
      transport.handleRequest.mock.invocationCallOrder[0],
    );
  });
  it.each([false, true])(
    'closes the server on response close and handles close failure=%s',
    async (fails) => {
      const error = new Error('close failed');
      if (fails) server.close.mockRejectedValue(error);
      await controller.handlePost(request, response as unknown as Response);
      expect(response.once).toHaveBeenCalledWith('close', expect.any(Function));
      const close = response.once.mock.calls[0][1];
      close();
      await Promise.resolve();
      expect(server.close).toHaveBeenCalledTimes(1);
      if (fails) expect(errorLog).toHaveBeenCalledWith(error);
    },
  );
  it.each(['connect', 'handleRequest'] as const)(
    'returns a sanitized JSON-RPC error when %s fails',
    async (stage) => {
      const error = new Error('password=secret');
      if (stage === 'connect') server.connect.mockRejectedValue(error);
      else transport.handleRequest.mockRejectedValue(error);
      await controller.handlePost(request, response as unknown as Response);
      expect(response.status).toHaveBeenCalledWith(500);
      expect(response.json).toHaveBeenCalledWith({
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
      expect(JSON.stringify(response.json.mock.calls)).not.toContain('secret');
      if (stage === 'connect')
        expect(transport.handleRequest).not.toHaveBeenCalled();
    },
  );
  it.each([false, true])(
    'does not resend headers after a failure when ended=%s',
    async (ended) => {
      response.headersSent = true;
      response.writableEnded = ended;
      transport.handleRequest.mockRejectedValue(new Error('request failed'));
      await controller.handlePost(request, response as unknown as Response);
      expect(response.status).not.toHaveBeenCalled();
      expect(response.end).toHaveBeenCalledTimes(ended ? 0 : 1);
    },
  );
  it.each(['handleGet', 'handleDelete'] as const)(
    'rejects %s with POST-only method metadata',
    (method) => {
      controller[method](response as unknown as Response);
      expect(response.setHeader).toHaveBeenCalledWith('Allow', 'POST');
      expect(response.status).toHaveBeenCalledWith(405);
      expect(response.json).toHaveBeenCalledWith({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'Method not allowed' },
        id: null,
      });
      expect(createServer).not.toHaveBeenCalled();
    },
  );
});
