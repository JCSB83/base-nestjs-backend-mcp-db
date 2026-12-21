import { MetricsReaderPort, MetricsSnapshot } from '../ports/metrics-reader.port';

export class GetMetricsUseCase {
    constructor(private readonly metricsReader: MetricsReaderPort) {}

    execute(): Promise<MetricsSnapshot> {
        return this.metricsReader.read();
    }
}