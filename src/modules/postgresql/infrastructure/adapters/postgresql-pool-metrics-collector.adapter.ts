import { Injectable } from '@nestjs/common';
import { MetricCollector } from '@/modules/metrics/infrastructure/decorators/metric-collector.decorator';
import { MetricsCollectorPort } from '@/modules/metrics/application/ports/metrics-collector.port';
import { PostgreSQLService } from '../database/postgresql.service';
import { MetricsService } from '@/modules/metrics/infrastructure/services/metrics.service';

@Injectable()
@MetricCollector()
export class PostgreSQLPoolMetricsCollectorAdapter implements MetricsCollectorPort {
    constructor(private readonly postgreSQLService: PostgreSQLService,
                private readonly metricsService: MetricsService) {}

    collect(): void {
        for (const pool of this.postgreSQLService.getPoolMetrics()) {
            const labels = {
                engine: 'postgresql',
                connection_id: pool.connectionId,
            };
            this.metricsService.setGauge('db_pool_connections_open', 'Number of open database connections', labels, pool.connectionsOpen);
            this.metricsService.setGauge('db_pool_connections_in_use', 'Number of database connections in use', labels, pool.connectionsInUse);
            this.metricsService.setGauge('db_pool_connections_idle', 'Number of idle database connections', labels, pool.connectionsIdle);
            this.metricsService.setGauge('db_pool_connections_min', 'Minimum configured database connections', labels, pool.poolMin);
            this.metricsService.setGauge('db_pool_connections_max', 'Maximum configured database connections', labels, pool.poolMax);
            this.metricsService.setGauge('db_pool_connections_waiting', 'Number of requests waiting for a database connection', labels, pool.connectionsWaiting);
        }
    }
}