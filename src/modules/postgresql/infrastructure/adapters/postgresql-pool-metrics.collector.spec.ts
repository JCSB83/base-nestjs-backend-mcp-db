import 'reflect-metadata';
import { PostgreSQLPoolMetricsCollectorAdapter } from './postgresql-pool-metrics-collector.adapter';
import type { PostgreSQLService } from '../database/postgresql.service';
import type { MetricsService } from '@/modules/metrics/infrastructure/services/metrics.service';
import { METRICS_COLLECTOR_METADATA } from '@/modules/metrics/infrastructure/decorators/metric-collector.decorator';

jest.mock('../database/postgresql.service', () => ({
  PostgreSQLService: class {},
}));
jest.mock('@/modules/metrics/infrastructure/services/metrics.service', () => ({
  MetricsService: class {},
}));

describe('PostgreSQLPoolMetricsCollectorAdapter', () => {
  const database = {
    getPoolMetrics: jest.fn<
      ReturnType<PostgreSQLService['getPoolMetrics']>,
      []
    >(),
  };
  const metrics = {
    setGauge: jest.fn<void, [string, string, Record<string, string>, number]>(),
  };
  const collector = new PostgreSQLPoolMetricsCollectorAdapter(
    database as unknown as PostgreSQLService,
    metrics as unknown as MetricsService,
  );
  beforeEach(() => jest.resetAllMocks());
  it('publishes per-connection gauges without credentials', () => {
    database.getPoolMetrics.mockReturnValue([
      {
        connectionId: 'a',
        connectionsOpen: 5,
        connectionsInUse: 2,
        connectionsIdle: 3,
        poolMin: 0,
        poolMax: 10,
        connectionsWaiting: 4,
      },
      {
        connectionId: 'b',
        connectionsOpen: 0,
        connectionsInUse: 0,
        connectionsIdle: 0,
        poolMin: 0,
        poolMax: 5,
        connectionsWaiting: 0,
      },
    ]);

    collector.collect();

    expect(
      Reflect.getMetadata(
        METRICS_COLLECTOR_METADATA,
        PostgreSQLPoolMetricsCollectorAdapter,
      ),
    ).toBe(true);
    const expected = [
      ['db_pool_connections_open', 5, 0],
      ['db_pool_connections_in_use', 2, 0],
      ['db_pool_connections_idle', 3, 0],
      ['db_pool_connections_min', 0, 0],
      ['db_pool_connections_max', 10, 5],
      ['db_pool_connections_waiting', 4, 0],
    ] as const;
    expect(metrics.setGauge).toHaveBeenCalledTimes(expected.length * 2);
    for (const [name, a, b] of expected) {
      expect(metrics.setGauge).toHaveBeenCalledWith(
        name,
        expect.any(String),
        { engine: 'postgresql', connection_id: 'a' },
        a,
      );
      expect(metrics.setGauge).toHaveBeenCalledWith(
        name,
        expect.any(String),
        { engine: 'postgresql', connection_id: 'b' },
        b,
      );
    }
    expect(JSON.stringify(metrics.setGauge.mock.calls)).not.toMatch(
      /password|user/,
    );
  });
  it('does not publish gauges when no pools exist', () => {
    database.getPoolMetrics.mockReturnValue([]);
    collector.collect();
    expect(metrics.setGauge).not.toHaveBeenCalled();
  });
  it('reads fresh metrics on every collection', () => {
    database.getPoolMetrics.mockReturnValue([]);
    collector.collect();
    collector.collect();
    expect(database.getPoolMetrics).toHaveBeenCalledTimes(2);
  });
  it('propagates collection failures', () => {
    const error = new Error('pool unavailable');
    database.getPoolMetrics.mockImplementation(() => {
      throw error;
    });
    expect(() => collector.collect()).toThrow(error);
    expect(metrics.setGauge).not.toHaveBeenCalled();
  });
});
