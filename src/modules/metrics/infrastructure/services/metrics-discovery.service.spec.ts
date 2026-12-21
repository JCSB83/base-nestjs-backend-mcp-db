import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { MetricCollector } from '../decorators/metric-collector.decorator';
import { MetricsDiscoveryService } from './metrics-discovery.service';
import type { MetricsService } from './metrics.service';

describe('MetricsDiscoveryService', () => {
  @MetricCollector()
  class Collector {
    collect = jest.fn();
  }
  class OrdinaryProvider {}
  const getProviders = jest.fn();
  const registerCollector = jest.fn();
  const service = new MetricsDiscoveryService(
    { getProviders } as unknown as DiscoveryService,
    new Reflector(),
    { registerCollector } as unknown as MetricsService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('registers only instantiated decorated collectors without collecting during discovery', () => {
    const collector = new Collector();
    getProviders.mockReturnValue([
      { instance: null, metatype: Collector },
      { instance: {}, metatype: undefined },
      { instance: new OrdinaryProvider(), metatype: OrdinaryProvider },
      { instance: collector, metatype: Collector, name: 'Collector' },
    ]);

    service.onApplicationBootstrap();

    expect(registerCollector).toHaveBeenCalledTimes(1);
    expect(registerCollector).toHaveBeenCalledWith(collector);
    expect(collector.collect).not.toHaveBeenCalled();
  });

  it.each([{}, { collect: 42 }, 'invalid'])(
    'rejects invalid decorated instances %j',
    (instance) => {
      getProviders.mockReturnValue([
        { instance, metatype: Collector, name: 'Broken' },
      ]);

      expect(() => service.onApplicationBootstrap()).toThrow(
        'Invalid metrics collector: Broken',
      );
      expect(registerCollector).not.toHaveBeenCalled();
    },
  );

  it('accepts an empty provider registry', () => {
    getProviders.mockReturnValue([]);

    service.onApplicationBootstrap();

    expect(registerCollector).not.toHaveBeenCalled();
  });
});
