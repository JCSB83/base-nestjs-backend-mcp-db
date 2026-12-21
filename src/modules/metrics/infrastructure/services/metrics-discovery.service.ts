import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { METRICS_COLLECTOR_METADATA } from '../decorators/metric-collector.decorator';
import { MetricsService } from './metrics.service';
import { MetricsCollectorPort } from '../../application/ports/metrics-collector.port';

@Injectable()
export class MetricsDiscoveryService implements OnApplicationBootstrap {
    private readonly logger = new Logger(MetricsDiscoveryService.name);

    constructor(private readonly discoveryService: DiscoveryService,
                private readonly reflector: Reflector,
                private readonly metricsService: MetricsService) {}

    onApplicationBootstrap(): void {
        const providers = this.discoveryService.getProviders();
        for (const provider of providers) {
            const { instance, metatype } = provider;
            if (!instance || !metatype) {
                continue;
            }
            const isCollector = this.reflector.get<boolean>(METRICS_COLLECTOR_METADATA, metatype);
            if (!isCollector) {
                continue;
            }
            if (!this.isMetricsCollector(instance)) {
                throw new Error(`Invalid metrics collector: ${provider.name}`);
            }
            this.metricsService.registerCollector(instance);
            this.logger.log(`Metrics collector registered: ${provider.name}`);
        }
    }

    private isMetricsCollector(instance: unknown): instance is MetricsCollectorPort {
        return (typeof instance === 'object' && instance !== null && 'collect' in instance && typeof instance.collect === 'function');
    }
}