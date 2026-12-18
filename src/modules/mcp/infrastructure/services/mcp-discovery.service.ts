import { Injectable, Logger } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { MCP_TOOL_METADATA } from '../decorators/mcp-tool.decorator';
import type { McpToolRegister } from '../contracts/mcp-tool.port';

@Injectable()
export class McpDiscoveryService {
    private readonly logger = new Logger(McpDiscoveryService.name);

    constructor(private readonly discoveryService: DiscoveryService,
                private readonly reflector: Reflector) {}

    discoverTools(): McpToolRegister[] {
        const tools: McpToolRegister[] = [];
        for (const provider of this.discoveryService.getProviders()) {
            if (!provider.metatype || !provider.instance) {
                continue;
            }
            const isMcpTool = this.reflector.get<boolean>(
                MCP_TOOL_METADATA,
                provider.metatype,
            );
            if (!isMcpTool) {
                continue;
            }
            const instance = provider.instance as McpToolRegister;
            if (typeof instance.register !== 'function') {
                throw new Error(`Invalid MCP tool: ${provider.metatype.name}`);
            }
            tools.push(instance);
            this.logger.debug(`MCP tool discovered: ${provider.metatype.name}`);
        }
        return tools;
    }
}