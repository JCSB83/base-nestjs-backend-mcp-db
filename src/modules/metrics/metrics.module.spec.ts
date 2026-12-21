import { Logger, RequestMethod } from '@nestjs/common';
import { MetricsModule } from './metrics.module';
import { MetricsMiddleware } from './infrastructure/middleware/metrics.middleware';
import { Test } from '@nestjs/testing';
import { MetricsService } from './infrastructure/services/metrics.service';
import { MetricsReaderPort } from './application/ports/metrics-reader.port';
import { GetMetricsUseCase } from './application/use-cases/get-metrics.use-case';
import { PrometheusMetricsReaderAdapter } from './infrastructure/adapters/prometheus-metrics-reader.adapter';

jest.mock('@/app.config', () => ({ AppConfig: class {} }));
jest.mock('./presentation/controllers/metrics.controller', () => ({
  MetricsController: class {},
}));

describe('MetricsModule', () => {
  afterEach(() => jest.restoreAllMocks());

  it('wires the reader adapter and use case to the metrics service', async () => {
    const getMetrics = jest
      .fn<Promise<string>, []>()
      .mockResolvedValue('pool 2');
    const getContentType = jest.fn<string, []>().mockReturnValue('text/plain');
    const module = await Test.createTestingModule({ imports: [MetricsModule] })
      .overrideProvider(MetricsMiddleware)
      .useValue({})
      .overrideProvider(MetricsService)
      .useValue({ getMetrics, getContentType })
      .compile();

    try {
      const snapshot = await module.get(GetMetricsUseCase).execute();

      expect(module.get(MetricsReaderPort)).toBeInstanceOf(
        PrometheusMetricsReaderAdapter,
      );
      expect(snapshot).toEqual({
        content: 'pool 2',
        contentType: 'text/plain',
      });
      expect(getMetrics).toHaveBeenCalledTimes(1);
    } finally {
      await module.close();
    }
  });

  it('applies the middleware to all routes except GET metrics', () => {
    const forRoutes = jest.fn();
    const exclude = jest.fn().mockReturnValue({ forRoutes });
    const apply = jest.fn().mockReturnValue({ exclude });
    new MetricsModule().configure({ apply });
    expect(apply).toHaveBeenCalledWith(MetricsMiddleware);
    expect(exclude).toHaveBeenCalledWith({
      path: 'metrics',
      method: RequestMethod.GET,
    });
    expect(forRoutes).toHaveBeenCalledWith('*');
  });

  it('logs module initialization', () => {
    jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    new MetricsModule().onModuleInit();
    expect(jest.mocked(Logger).log).toHaveBeenCalledWith(
      'MetricsModule initialized',
    );
  });
});
