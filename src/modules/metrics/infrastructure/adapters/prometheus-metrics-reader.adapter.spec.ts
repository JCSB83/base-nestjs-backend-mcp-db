import { PrometheusMetricsReaderAdapter } from './prometheus-metrics-reader.adapter';
import type { MetricsService } from '../services/metrics.service';

describe('PrometheusMetricsReaderAdapter', () => {
  const getMetrics = jest.fn<Promise<string>, []>();
  const getContentType = jest.fn<string, []>();
  const adapter = new PrometheusMetricsReaderAdapter({
    getMetrics,
    getContentType,
  } as unknown as MetricsService);
  beforeEach(() => jest.resetAllMocks());

  it.each(['', 'requests_total 7\n'])(
    'preserves metrics content %j and its media type',
    async (content) => {
      getMetrics.mockResolvedValue(content);
      getContentType.mockReturnValue('text/plain; version=0.0.4');

      const result = await adapter.read();

      expect(result).toEqual({
        content,
        contentType: 'text/plain; version=0.0.4',
      });
      expect(getMetrics).toHaveBeenCalledTimes(1);
      expect(getContentType).toHaveBeenCalledTimes(1);
    },
  );

  it('propagates collection failures before reading the media type', async () => {
    const error = new Error('collection failed');
    getMetrics.mockRejectedValue(error);

    await expect(adapter.read()).rejects.toBe(error);
    expect(getContentType).not.toHaveBeenCalled();
  });

  it('propagates media type failures', async () => {
    getMetrics.mockResolvedValue('metric 1');
    const error = new Error('media type unavailable');
    getContentType.mockImplementation(() => {
      throw error;
    });

    await expect(adapter.read()).rejects.toBe(error);
  });
});
