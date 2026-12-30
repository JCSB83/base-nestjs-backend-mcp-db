import { Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfigModule } from './app.config.module';

jest.mock('@nestjs/config', () => ({
  ConfigModule: {
    forRoot: jest.fn().mockReturnValue(class MockConfigModule {}),
  },
  ConfigService: class {},
}));

describe('AppConfigModule', () => {
  const options = jest.mocked(ConfigModule).forRoot.mock.calls[0][0];
  const validate = options?.validate;
  const base = {
    PORT: '3000',
    ENVIRONMENT: 'QA',
    LOG_MODE: 'log4js',
    LOG_LEVEL: 'INFO',
    POSTGRES_QUERY_TIMEOUT: '10000',
    POSTGRES_MAX_ROWS: '25',
    ORACLE_MAX_ROWS: '50',
  };

  afterEach(() => jest.restoreAllMocks());

  it('validates globally, converts limits and preserves unknown settings', () => {
    expect(options?.isGlobal).toBe(true);
    if (!validate) throw new Error('Missing validator');
    const result: unknown = validate({ ...base, EXTRA_VAR: 'preserved' });
    expect(result).toEqual({
      ...base,
      PORT: 3000,
      EXTRA_VAR: 'preserved',
      ORACLE_CALLTIMEOUT: 30000,
      APP_NAME: 'base-nestjs-backend-mcp-db',
      APP_DESCRIPTION: '',
      APP_VERSION: '1.0.0',
      LOG_DIR: './logs',
      LOG_NAME: 'base-nestjs-backend-mcp-db',
      POSTGRES_QUERY_TIMEOUT: 10000,
      POSTGRES_MAX_ROWS: 25,
      ORACLE_MAX_ROWS: 50,
      ORACLE_MODE: 'thin',
      CONNECTIONS_FILE: 'config/connections.json',
    });
  });

  it('reports errors from all schemas without aborting early', () => {
    if (!validate) throw new Error('Missing validator');
    expect(() =>
      validate({
        ...base,
        PORT: -1,
        ENVIRONMENT: 'invalid',
        POSTGRES_MAX_ROWS: 0,
        ORACLE_MODE: 'invalid',
      }),
    ).toThrow(
      /Config validation error:.*PORT.*ENVIRONMENT.*POSTGRES_MAX_ROWS.*ORACLE_MODE/,
    );
  });

  it.each([
    ['PORT', undefined, '"PORT" is required'],
    ['POSTGRES_MAX_ROWS', 'invalid', '"POSTGRES_MAX_ROWS" must be a number'],
    ['ORACLE_MAX_ROWS', 'invalid', '"ORACLE_MAX_ROWS" must be a number'],
  ] as const)('rejects %s with value %s', (key, value, message) => {
    if (!validate) throw new Error('Missing validator');
    expect(() => validate({ ...base, [key]: value })).toThrow(
      new Error(`Config validation error: ${message}`),
    );
  });

  it('logs initialization', () => {
    jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    new AppConfigModule().onModuleInit();
    expect(jest.mocked(Logger).log).toHaveBeenCalledWith(
      'AppConfigModule initialized',
    );
  });
});
