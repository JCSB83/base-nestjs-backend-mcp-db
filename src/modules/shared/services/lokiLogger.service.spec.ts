import axios from 'axios';
import type { AppConfig } from '@/app.config';
import { LogLevel, LokiLoggerService } from './lokiLogger.service';

jest.mock('@/app.config', () => ({ AppConfig: class {} }));

jest.mock('axios', () => ({
  __esModule: true,
  default: { create: jest.fn() },
}));

describe('LokiLoggerService', () => {
  const post = jest.fn<Promise<unknown>, [string, unknown]>();
  const config = {
    lokiURL: 'http://loki:3100',
    appName: 'app',
    environment: 'QA',
    logLevel: LogLevel.ALL,
  };
  let service: LokiLoggerService;
  let createClient: jest.SpiedFunction<typeof axios.create>;
  let consoleLog: jest.SpiedFunction<typeof console.log>;
  let consoleDebug: jest.SpiedFunction<typeof console.debug>;
  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-01-02T03:04:05Z'));
    consoleLog = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    consoleDebug = jest
      .spyOn(console, 'debug')
      .mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    config.logLevel = LogLevel.ALL;
    post.mockResolvedValue({});
    createClient = jest
      .spyOn(axios, 'create')
      .mockReturnValue({ post } as unknown as ReturnType<typeof axios.create>);
    service = new LokiLoggerService(config as AppConfig);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('configura el cliente con URL, timeout y JSON', () => {
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(createClient).toHaveBeenCalledWith({
      baseURL: config.lokiURL,
      timeout: 5000,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  it.each([
    ['log', 'info', 'log'],
    ['error', 'error', 'log'],
    ['warn', 'warn', 'log'],
    ['debug', 'debug', 'debug'],
    ['verbose', 'trace', 'log'],
    ['fatal', 'fatal', 'log'],
  ] as const)(
    'envía %s con etiquetas, timestamp y parámetros',
    async (method, level, output) => {
      service[method]('message', { id: 1 }, 'context');
      await flush();
      expect(post).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenCalledWith('/loki/api/v1/push', {
        streams: [
          {
            stream: { app: 'app', environment: 'QA', level },
            values: [
              [
                Date.now() + '000000',
                JSON.stringify({
                  message: 'message',
                  params: [{ id: 1 }, 'context'],
                }),
              ],
            ],
          },
        ],
      });
      const consoleOutput = output === 'debug' ? consoleDebug : consoleLog;
      expect(consoleOutput).toHaveBeenCalledTimes(1);
      expect(consoleOutput).toHaveBeenCalledWith(
        expect.stringContaining('[loki ON] [' + level.toUpperCase() + ']'),
      );
    },
  );

  it.each([
    [LogLevel.ALL, ['info', 'error', 'warn', 'debug', 'trace', 'fatal']],
    [LogLevel.TRACE, ['info', 'error', 'warn', 'debug', 'trace', 'fatal']],
    [LogLevel.DEBUG, ['info', 'error', 'warn', 'debug', 'fatal']],
    [LogLevel.INFO, ['info', 'error', 'warn', 'fatal']],
    [LogLevel.MARK, ['error', 'warn', 'fatal']],
    [LogLevel.WARN, ['error', 'warn', 'fatal']],
    [LogLevel.ERROR, ['error', 'fatal']],
    [LogLevel.FATAL, ['fatal']],
    [LogLevel.OFF, []],
  ] as const)(
    'envía únicamente los niveles permitidos por el umbral %s',
    async (threshold, levels) => {
      config.logLevel = threshold;
      for (const method of [
        'log',
        'error',
        'warn',
        'debug',
        'verbose',
        'fatal',
      ] as const)
        service[method]('hidden');
      await flush();
      expect(post).toHaveBeenCalledTimes(levels.length);
      levels.forEach((level, index) => {
        expect(post).toHaveBeenNthCalledWith(index + 1, '/loki/api/v1/push', {
          streams: [
            {
              stream: { app: 'app', environment: 'QA', level },
              values: [
                [
                  Date.now() + '000000',
                  JSON.stringify({ message: 'hidden', params: [] }),
                ],
              ],
            },
          ],
        });
      });
      expect(console.debug).toHaveBeenCalledTimes(
        levels.some((level) => level === 'debug') ? 1 : 0,
      );
      expect(console.log).toHaveBeenCalledTimes(
        levels.filter((level) => level !== 'debug').length,
      );
      expect(console.error).not.toHaveBeenCalled();
    },
  );

  it('serializa errores con stack y parámetros', async () => {
    const error = new Error('failure');
    service.error(error, 'context');
    await flush();
    expect(post).toHaveBeenCalledWith('/loki/api/v1/push', {
      streams: [
        {
          stream: { app: 'app', environment: 'QA', level: 'error' },
          values: [
            [
              Date.now() + '000000',
              JSON.stringify({
                message: error.message,
                stack: error.stack,
                params: ['context'],
              }),
            ],
          ],
        },
      ],
    });
  });

  it.each([null, undefined, '', { id: 1 }])(
    'serializa mensajes %s',
    async (message: unknown) => {
      service.log(message);
      await flush();
      expect(post).toHaveBeenCalledWith('/loki/api/v1/push', {
        streams: [
          {
            stream: { app: 'app', environment: 'QA', level: 'info' },
            values: [
              [Date.now() + '000000', JSON.stringify({ message, params: [] })],
            ],
          },
        ],
      });
    },
  );

  it('absorbe fallos HTTP, muestra Loki OFF y evita recursión', async () => {
    const error = new Error('network down');
    post.mockRejectedValue(error);
    expect(() => service.error('failure')).not.toThrow();
    await flush();
    expect(post).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(
      'Error enviando log a Loki:',
      error,
    );
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining('[loki OFF] [ERROR]'),
    );
  });
});
