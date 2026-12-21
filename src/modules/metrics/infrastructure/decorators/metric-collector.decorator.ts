import { SetMetadata } from '@nestjs/common';
export const METRICS_COLLECTOR_METADATA = 'metrics:collector';
export const MetricCollector = () => SetMetadata(METRICS_COLLECTOR_METADATA, true);