import type * as log4js from 'log4js';
import type { AppConfig } from '@/app.config';
import type { Log4jsLoggerService } from './log4jsLogger.service';

jest.mock('@/app.config', () => ({ AppConfig: class {} }));
jest.mock('log4js', () => ({ configure: jest.fn(), getLogger: jest.fn() }));

describe('Log4jsLoggerService', () => {
  const logger = {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    trace: jest.fn(),
    fatal: jest.fn(),
  };
  let service: Log4jsLoggerService;
  let logModule: jest.Mocked<typeof log4js>;
  let Service: typeof Log4jsLoggerService;
  const config = {
    appName: 'app',
    logDir: './logs',
    logLevel: 'WARN',
  } as AppConfig;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.isolateModules(() => {
      logModule = jest.requireMock<jest.Mocked<typeof log4js>>('log4js');
      jest
        .mocked(logModule.getLogger)
        .mockReturnValue(logger as unknown as log4js.Logger);
      Service = jest.requireActual<typeof import('./log4jsLogger.service')>(
        './log4jsLogger.service',
      ).Log4jsLoggerService;
      service = new Service(config);
    });
  });

  it('configura los destinos, la rotación y el nivel de logging', () => {
    expect(logModule.configure).toHaveBeenCalledTimes(1);
    expect(logModule.getLogger).toHaveBeenCalledWith('app');
    expect(logModule.configure).toHaveBeenCalledWith({
      appenders: {
        console: { type: 'stdout' },
        file: {
          type: 'dateFile',
          filename: './logs/app',
          pattern: 'yyyy-MM-dd.log',
          keepFileExt: true,
          alwaysIncludePattern: true,
          fileNameSep: '-',
          maxLogSize: 2 * 1024 * 1024,
          numBackups: 30,
          compress: false,
          layout: {
            type: 'pattern',
            pattern: '%d{yyyy-MM-dd hh:mm:ss.SSS} [%p] %m',
          },
        },
      },
      categories: {
        default: { appenders: ['console', 'file'], level: 'WARN' },
      },
    });
  });

  it('configura una sola vez y obtiene un logger para cada instancia', () => {
    new Service({ ...config, appName: 'another-app' } as AppConfig);

    expect(logModule.configure).toHaveBeenCalledTimes(1);
    expect(logModule.getLogger).toHaveBeenCalledTimes(2);
    expect(logModule.getLogger).toHaveBeenNthCalledWith(1, 'app');
    expect(logModule.getLogger).toHaveBeenNthCalledWith(2, 'another-app');
  });

  it('no vuelve a configurar log4js si ya fue configurado', () => {
    jest.mocked(logModule.configure).mockClear();
    jest.mocked(logModule.getLogger).mockClear();

    service['configure']();

    expect(logModule.configure).not.toHaveBeenCalled();
    expect(logModule.getLogger).not.toHaveBeenCalled();
  });

  it.each([
    ['log', 'info'],
    ['error', 'error'],
    ['warn', 'warn'],
    ['debug', 'debug'],
    ['verbose', 'trace'],
    ['fatal', 'fatal'],
  ] as const)(
    'delega %s con el mensaje y todos sus parámetros',
    (method, target) => {
      service[method]({ message: 'hello' }, 'context', 42);
      expect(logger[target]).toHaveBeenCalledTimes(1);
      expect(logger[target]).toHaveBeenCalledWith(
        { message: 'hello' },
        'context',
        42,
      );
    },
  );
});
