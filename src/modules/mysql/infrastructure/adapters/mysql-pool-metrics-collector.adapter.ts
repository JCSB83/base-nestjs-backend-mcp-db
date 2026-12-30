import { Injectable } from '@nestjs/common';
import { MetricCollector } from '@/modules/metrics/infrastructure/decorators/metric-collector.decorator';
import { MetricsCollectorPort } from '@/modules/metrics/application/ports/metrics-collector.port';
import { MysqlService } from '../database/mysql.service';
import { MetricsService } from '@/modules/metrics/infrastructure/services/metrics.service';

@Injectable()
@MetricCollector()
export class MysqlPoolMetricsCollectorAdapter implements MetricsCollectorPort {
    constructor(private readonly mysqlService: MysqlService,
                private readonly metricsService: MetricsService) {}

    collect(): void {
        for (const pool of this.mysqlService.getPoolMetrics()) {
            const labels = {
                engine: 'mysql',
                connection_id: pool.connectionId,
            };
            this.metricsService.setGauge('db_pool_connections_in_use', 'Number of database connections in use', labels, pool.connectionsInUse);
            this.metricsService.setGauge('db_pool_connections_max', 'Maximum configured database connections', labels, pool.poolMax);
            this.metricsService.setGauge('db_pool_connections_pending', 'Number of requests pending for a database connection', labels, pool.connectionsPending);
        }
    }
}