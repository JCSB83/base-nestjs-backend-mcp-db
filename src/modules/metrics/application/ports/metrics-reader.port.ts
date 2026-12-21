export interface MetricsSnapshot {
    readonly content: string;
    readonly contentType: string;
}

export abstract class MetricsReaderPort {
    abstract read(): Promise<MetricsSnapshot>;
}