import * as client from '@prometheus-io/client';
import { MetricsService } from './metrics.service';

jest.mock('@prometheus-io/client', () => ({
  Registry: jest.fn(),
  collectDefaultMetrics: jest.fn(),
  Counter: jest.fn(),
  Histogram: jest.fn(),
  Gauge: jest.fn(),
}));

describe('MetricsService', () => {
  const metrics = jest.fn<Promise<string>, []>();
  const inc = jest.fn();
  const observe = jest.fn();
  const set = jest.fn();
  const registry = {
    metrics,
    contentType: 'text/plain; version=0.0.4; charset=utf-8',
  };
  let service: MetricsService;

  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(client.Registry)
      .mockImplementation(() => registry as unknown as client.Registry);
    jest
      .mocked(client.Counter)
      .mockImplementation(() => ({ inc }) as unknown as client.Counter<string>);
    jest
      .mocked(client.Histogram)
      .mockImplementation(
        () => ({ observe }) as unknown as client.Histogram<string>,
      );
    service = new MetricsService();
    jest
      .mocked(client.Gauge)
      .mockImplementation(() => ({ set }) as unknown as client.Gauge<string>);
  });

  it('registers default metrics in an isolated registry and exposes its content', async () => {
    expect(client.collectDefaultMetrics).toHaveBeenCalledWith({
      register: registry,
    });
    metrics.mockResolvedValue('metric 1');
    await expect(service.getMetrics()).resolves.toBe('metric 1');
    expect(service.getContentType()).toBe(registry.contentType);
  });

  it('propagates registry failures', async () => {
    const error = new Error('collection failed');
    metrics.mockRejectedValue(error);
    await expect(service.getMetrics()).rejects.toBe(error);
  });

  it('creates and reuses counters independently of label order', () => {
    service.incrementCounter('requests', 'Requests', { z: 'last', a: 'first' });
    service.incrementCounter(
      'requests',
      'Requests',
      { a: 'other', z: 'last' },
      3,
    );
    expect(client.Counter).toHaveBeenCalledTimes(1);
    expect(client.Counter).toHaveBeenCalledWith({
      name: 'requests',
      help: 'Requests',
      labelNames: ['a', 'z'],
      registers: [registry],
    });
    expect(inc).toHaveBeenNthCalledWith(1, { z: 'last', a: 'first' }, 1);
    expect(inc).toHaveBeenNthCalledWith(2, { a: 'other', z: 'last' }, 3);
  });

  it('rejects changed labels for an existing counter', () => {
    service.incrementCounter('requests', 'Requests', { method: 'GET' });
    expect(() =>
      service.incrementCounter('requests', 'Requests', { route: '/' }),
    ).toThrow(
      "Counter 'requests' ya existe con labels [method], pero intentaste usar [route]",
    );
    expect(inc).toHaveBeenCalledTimes(1);
  });

  it('creates and reuses histograms with buckets and sorted labels', () => {
    service.observeHistogram(
      'duration',
      'Duration',
      { z: 'last', a: 'first' },
      0.25,
    );
    service.observeHistogram(
      'duration',
      'Duration',
      { a: 'first', z: 'last' },
      0,
    );
    expect(client.Histogram).toHaveBeenCalledTimes(1);
    expect(client.Histogram).toHaveBeenCalledWith({
      name: 'duration',
      help: 'Duration',
      labelNames: ['a', 'z'],
      registers: [registry],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    });
    expect(observe).toHaveBeenNthCalledWith(1, { z: 'last', a: 'first' }, 0.25);
    expect(observe).toHaveBeenNthCalledWith(2, { a: 'first', z: 'last' }, 0);
  });

  it('rejects changed labels for an existing histogram', () => {
    service.observeHistogram('duration', 'Duration', { method: 'GET' }, 1);
    expect(() =>
      service.observeHistogram('duration', 'Duration', {}, 1),
    ).toThrow("Histogram 'duration' tiene etiquetas diferentes");
    expect(observe).toHaveBeenCalledTimes(1);
  });

  it('supports unlabeled metrics and isolates distinct names', () => {
    for (const name of ['first', 'second']) {
      service.incrementCounter(name, name, {}, 0);
      service.incrementCounter(name, name, {});
      service.observeHistogram(name, name, {}, 0);
      service.observeHistogram(name, name, {}, 1);
    }
    expect(client.Counter).toHaveBeenCalledTimes(2);
    expect(client.Histogram).toHaveBeenCalledTimes(2);
    expect(inc).toHaveBeenCalledTimes(4);
    expect(observe).toHaveBeenCalledTimes(4);
  });

  it('propagates client errors when incrementing or observing', () => {
    inc.mockImplementation(() => {
      throw new Error('invalid counter');
    });
    observe.mockImplementation(() => {
      throw new Error('invalid histogram');
    });
    expect(() => service.incrementCounter('counter', '', {})).toThrow(
      'invalid counter',
    );
    expect(() => service.observeHistogram('histogram', '', {}, 1)).toThrow(
      'invalid histogram',
    );
  });

  it('reuses gauges with reordered labels and updates their values', () => {
    service.setGauge(
      'pool',
      'Pool',
      { engine: 'oracle', connection_id: 'a' },
      3,
    );

    service.setGauge(
      'pool',
      'Pool',
      { connection_id: 'b', engine: 'oracle' },
      0,
    );

    expect(client.Gauge).toHaveBeenCalledTimes(1);
    expect(client.Gauge).toHaveBeenCalledWith({
      name: 'pool',
      help: 'Pool',
      labelNames: ['connection_id', 'engine'],
      registers: [registry],
    });
    expect(set).toHaveBeenNthCalledWith(
      1,
      { engine: 'oracle', connection_id: 'a' },
      3,
    );
    expect(set).toHaveBeenNthCalledWith(
      2,
      { connection_id: 'b', engine: 'oracle' },
      0,
    );
  });

  it('rejects changed gauge labels without publishing a value', () => {
    service.setGauge('pool', 'Pool', { engine: 'oracle' }, 1);

    expect(() => service.setGauge('pool', 'Pool', {}, 0)).toThrow(
      "Gauge 'pool' tiene etiquetas diferentes",
    );
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('collects once per reader invocation and deduplicates registered collectors', async () => {
    const collector = { collect: jest.fn() };
    service.registerCollector(collector);
    service.registerCollector(collector);
    metrics.mockResolvedValue('pool 1');

    await service.getMetrics();
    await service.getMetrics();

    expect(collector.collect).toHaveBeenCalledTimes(2);
    expect(collector.collect.mock.invocationCallOrder[0]).toBeLessThan(
      metrics.mock.invocationCallOrder[0],
    );
  });

  it('stops invoking an unregistered collector while retaining other collectors', async () => {
    const removed = { collect: jest.fn() };
    const retained = { collect: jest.fn() };
    service.registerCollector(removed);
    service.registerCollector(retained);
    service.unregisterCollector(removed);
    metrics.mockResolvedValue('pool 1');

    await service.getMetrics();

    expect(removed.collect).not.toHaveBeenCalled();
    expect(retained.collect).toHaveBeenCalledTimes(1);
  });

  it('propagates collector failures without exporting a partial snapshot', async () => {
    const error = new Error('collector failed');
    service.registerCollector({
      collect: () => {
        throw error;
      },
    });

    await expect(service.getMetrics()).rejects.toBe(error);
    expect(metrics).not.toHaveBeenCalled();
  });
});
