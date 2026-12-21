import { Global, Logger, MiddlewareConsumer, Module, NestModule, OnModuleInit, RequestMethod } from '@nestjs/common';
import { MetricsService } from './infrastructure/services/metrics.service';
import { MetricsController } from './presentation/controllers/metrics.controller';
import { MetricsMiddleware } from './infrastructure/middleware/metrics.middleware';
import { DiscoveryModule } from '@nestjs/core';
import { MetricsDiscoveryService } from './infrastructure/services/metrics-discovery.service';
import { MetricsReaderPort } from './application/ports/metrics-reader.port';
import { PrometheusMetricsReaderAdapter } from './infrastructure/adapters/prometheus-metrics-reader.adapter';
import { GetMetricsUseCase } from './application/use-cases/get-metrics.use-case';

@Global()
@Module({
    imports: [ 
        DiscoveryModule 
    ],
    providers: [
        MetricsService, 
        MetricsDiscoveryService, 
        {
            provide: MetricsReaderPort,
            useClass: PrometheusMetricsReaderAdapter,
        },
        {
            provide: GetMetricsUseCase,
            inject: [MetricsReaderPort],
            useFactory: (port: MetricsReaderPort) => new GetMetricsUseCase(port)
        },
        MetricsMiddleware
    ],
    controllers: [
        MetricsController
    ],
    exports: [
        MetricsService
    ]
})
export class MetricsModule implements NestModule, OnModuleInit {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(MetricsMiddleware)
                .exclude({
            path: 'metrics',
            method: RequestMethod.GET,
        })
        .forRoutes('*');
    }

    onModuleInit() {
        Logger.log('MetricsModule initialized');
    }
}
