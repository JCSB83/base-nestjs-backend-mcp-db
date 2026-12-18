import { Controller, Post, Get, Delete, Req, Res, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { McpServerService } from '../../infrastructure/services/mcp-server.service';

@Controller('mcp')
export class McpController {
    private readonly logger = new Logger(McpController.name);

    constructor(private readonly mcpServerService: McpServerService) {}

    @Post()
    async handlePost(@Req() request: Request, @Res() response: Response): Promise<void> {
        const server = this.mcpServerService.createServer();
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        response.once('close', () => {
            void server.close().catch((error: unknown) => {
                this.logger.error(error);
            });
        });

        try {
            await server.connect(transport);
            await transport.handleRequest(request, response, request.body);
        } catch (error) {
            this.logger.error('MCP request failed', error);
            if (!response.headersSent) {
                response.status(500).json({
                    jsonrpc: '2.0',
                    error: {
                        code: -32603,
                        message: 'Internal server error',
                    },
                    id: null,
                });
            } else if (!response.writableEnded) {
                response.end();
            }
        }
    }

    @Get()
    handleGet(@Res() response: Response): void {
        this.methodNotAllowed(response);
    }

    @Delete()
    handleDelete(@Res() response: Response): void {
        this.methodNotAllowed(response);
    }

    private methodNotAllowed(response: Response): void {
        response
            .setHeader('Allow', 'POST')
            .status(405)
            .json({
                jsonrpc: '2.0',
                error: {
                    code: -32000,
                    message: 'Method not allowed',
                },
                id: null,
            });
    }
}