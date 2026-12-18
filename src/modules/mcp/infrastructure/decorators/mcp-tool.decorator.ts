import { SetMetadata } from '@nestjs/common';

export const MCP_TOOL_METADATA = 'mcp:tool';
export const McpTool = () => SetMetadata(MCP_TOOL_METADATA, true);