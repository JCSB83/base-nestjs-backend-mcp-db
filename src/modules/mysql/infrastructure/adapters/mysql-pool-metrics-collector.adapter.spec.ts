import { MysqlPoolMetricsCollectorAdapter } from './mysql-pool-metrics-collector.adapter';
import type { MysqlService } from '../database/mysql.service';
import type { MetricsService } from '@/modules/metrics/infrastructure/services/metrics.service';

jest.mock('../database/mysql.service', () => ({ MysqlService: class {} }));
jest.mock('@/modules/metrics/infrastructure/services/metrics.service', () => ({
  MetricsService: class {},
}));

describe('MysqlPoolMetricsCollectorAdapter', () => {
  const service = { getPoolMetrics: jest.fn() };
  const metrics = { setGauge: jest.fn() };
  const collector = new MysqlPoolMetricsCollectorAdapter(
    service as unknown as MysqlService,
    metrics as unknown as MetricsService,
  );
  beforeEach(() => jest.resetAllMocks());
  it('publishes separate gauges for active and empty pools', () => {
    service.getPoolMetrics.mockReturnValue([
      {
        connectionId: 'a',
        connectionsInUse: 2,
        poolMax: 5,
        connectionsPending: 3,
      },
      {
        connectionId: 'b',
        connectionsInUse: 0,
        poolMax: 10,
        connectionsPending: 0,
      },
    ]);
    collector.collect();
    expect(metrics.setGauge).toHaveBeenCalledTimes(6);
    for (const [name, a, b] of [
      ['in_use', 2, 0],
      ['max', 5, 10],
      ['pending', 3, 0],
    ] as const) {
      expect(metrics.setGauge).toHaveBeenCalledWith(
        `db_pool_connections_${name}`,
        expect.any(String),
        { engine: 'mysql', connection_id: 'a' },
        a,
      );
      expect(metrics.setGauge).toHaveBeenCalledWith(
        `db_pool_connections_${name}`,
        expect.any(String),
        { engine: 'mysql', connection_id: 'b' },
        b,
      );
    }
  });
  it('reads fresh metrics and publishes nothing for no pools', () => {
    service.getPoolMetrics.mockReturnValue([]);
    collector.collect();
    collector.collect();
    expect(service.getPoolMetrics).toHaveBeenCalledTimes(2);
    expect(metrics.setGauge).not.toHaveBeenCalled();
  });
  it('propagates collection errors', () => {
    const error = new Error('unavailable');
    service.getPoolMetrics.mockImplementation(() => {
      throw error;
    });
    expect(() => collector.collect()).toThrow(error);
    expect(metrics.setGauge).not.toHaveBeenCalled();
  });
});
