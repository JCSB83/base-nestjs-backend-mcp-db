import { GetMetricsUseCase } from './get-metrics-use-case';
import type { MetricsSnapshot } from '../ports/metrics-reader.port';

describe('GetMetricsUseCase', () => {
  it('returns the snapshot from the reader without changing its content', async () => {
    const snapshot = {
      content: 'requests_total 3\n',
      contentType: 'text/plain',
    };
    const read = jest
      .fn<Promise<MetricsSnapshot>, []>()
      .mockResolvedValue(snapshot);
    const useCase = new GetMetricsUseCase({ read });

    const result = await useCase.execute();

    expect(result).toBe(snapshot);
    expect(read).toHaveBeenCalledWith();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('propagates reader failures without substituting an empty snapshot', async () => {
    const error = new Error('reader unavailable');
    const read = jest
      .fn<Promise<MetricsSnapshot>, []>()
      .mockRejectedValue(error);
    const useCase = new GetMetricsUseCase({ read });

    await expect(useCase.execute()).rejects.toBe(error);
  });
});
