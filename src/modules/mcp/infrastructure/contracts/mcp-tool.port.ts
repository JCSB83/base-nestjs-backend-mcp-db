import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

export interface McpToolRegister {
    register(server: McpServer): void;
}