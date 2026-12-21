import { Injectable } from "@nestjs/common";
import { MetricsReaderPort, MetricsSnapshot } from "../../application/ports/metrics-reader.port";
import { MetricsService } from "../services/metrics.service";

@Injectable()
export class PrometheusMetricsReaderAdapter implements MetricsReaderPort {

    constructor(private readonly metricsService: MetricsService) {}

    async read(): Promise<MetricsSnapshot> {
        return {
            content: await this.metricsService.getMetrics(),
            contentType: this.metricsService.getContentType(),
        };
    }
}