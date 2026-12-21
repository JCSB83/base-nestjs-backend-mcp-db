import { Logger } from '@nestjs/common';
import type { Response } from 'express';
import { MetricsController } from './metrics.controller';
import type { GetMetricsUseCase } from '../../application/use-cases/get-metrics-use-case';
import type { MetricsSnapshot } from '../../application/ports/metrics-reader.port';

describe('MetricsController', () => {
  const execute = jest.fn<Promise<MetricsSnapshot>, []>();
  const response = {
    locals: { logId: 'request-1' },
    set: jest.fn(),
    end: jest.fn(),
    status: jest.fn(),
    send: jest.fn(),
  };
  const controller = new MetricsController({
    execute,
  } as unknown as GetMetricsUseCase);
  beforeEach(() => {
    jest.resetAllMocks();
    response.status.mockReturnValue(response);
    jest.spyOn(Logger, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('writes the snapshot with its content type', async () => {
    execute.mockResolvedValue({
      content: 'requests_total 3\n',
      contentType: 'text/plain',
    });

    await controller.getMetrics(response as unknown as Response);

    expect(execute).toHaveBeenCalledWith();
    expect(response.set).toHaveBeenCalledWith('Content-type', 'text/plain');
    expect(response.end).toHaveBeenCalledWith('requests_total 3\n');
    expect(response.status).not.toHaveBeenCalled();
  });

  it.each(['collection', 'headers'])(
    'returns a generic error when %s fails',
    async (stage) => {
      const error = new Error('password=private-value');
      execute.mockResolvedValue({
        content: 'metric 1',
        contentType: 'text/plain',
      });
      if (stage === 'collection') execute.mockRejectedValue(error);
      else
        response.set.mockImplementation(() => {
          throw error;
        });

      await controller.getMetrics(response as unknown as Response);

      expect(response.status).toHaveBeenCalledWith(500);
      expect(response.send).toHaveBeenCalledWith('Error interno del servidor');
      expect(response.end).not.toHaveBeenCalled();
      expect(jest.mocked(Logger).error).toHaveBeenCalledWith(
        '[request-1] Error al intentar obtener metricas',
        { error: error.message, stack: error.stack },
      );
    },
  );
});
