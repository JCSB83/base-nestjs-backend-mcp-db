import { Injectable } from "@nestjs/common";
import { MetricCollector } from "@/modules/metrics/infrastructure/decorators/metric-collector.decorator";
import { MetricsCollectorPort } from "@/modules/metrics/application/ports/metrics-collector.port";
import { OracleService } from "../database/oracle.service";
import { MetricsService } from "@/modules/metrics/infrastructure/services/metrics.service";

@Injectable()
@MetricCollector()
export class OraclePoolMetricsCollectorAdapter implements MetricsCollectorPort {
    constructor(private readonly oracleService: OracleService,
                private readonly metricsService: MetricsService) {}

    collect(): void {
        for (const pool of this.oracleService.getPoolMetrics()) {
            const labels = {
                engine: 'oracle',
                connection_id: pool.connectionId,
            };
            this.metricsService.setGauge('db_pool_connections_open', 'Number of open database connections', labels, pool.connectionsOpen);
            this.metricsService.setGauge('db_pool_connections_in_use', 'Number of database connections in use', labels, pool.connectionsInUse);
            this.metricsService.setGauge('db_pool_connections_idle', 'Number of idle database connections', labels, pool.connectionsIdle);
            this.metricsService.setGauge('db_pool_connections_min', 'Minimum configured database connections', labels, pool.poolMin);
            this.metricsService.setGauge('db_pool_connections_max', 'Maximum configured database connections', labels, pool.poolMax);
        }
    }
}