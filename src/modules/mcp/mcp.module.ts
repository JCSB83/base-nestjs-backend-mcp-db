import { Logger, Module, OnModuleInit } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { McpDiscoveryService } from './infrastructure/services/mcp-discovery.service';
import { McpServerService } from './infrastructure/services/mcp-server.service';
import { McpController } from './presentation/controllers/mcp.controller';

@Module({
    imports: [
        DiscoveryModule,
    ],
    controllers: [
        McpController,
    ],
    providers: [
        McpDiscoveryService,
        McpServerService,
    ],
    exports: [
        McpServerService,
    ],
})
export class McpModule implements OnModuleInit {
    onModuleInit() {
        Logger.log('McpModule initialized');
    }
}