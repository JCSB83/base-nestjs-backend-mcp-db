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
    POSTGRES_HOST: 'localhost',
    POSTGRES_PORT: '5432',
    POSTGRES_DATABASE: 'test_db',
    POSTGRES_USER: 'test_user',
    POSTGRES_PASSWORD: 'test_password',
    POSTGRES_SSL: 'false',
    POSTGRES_POOL_MIN: '0',
    POSTGRES_POOL_MAX: '10',
    POSTGRES_IDLE_TIMEOUT: '30000',
    POSTGRES_CONNECTION_TIMEOUT: '5000',
    POSTGRES_QUERY_TIMEOUT: '10000',
    POSTGRES_ALLOWED_SCHEMAS: 'public',
  };

  afterEach(() => jest.restoreAllMocks());

  it('valida globalmente, convierte valores y conserva variables ajenas', () => {
    expect(options?.isGlobal).toBe(true);
    if (!validate) throw new Error('Missing validator');
    const result: unknown = validate({ ...base, EXTRA_VAR: 'preserved' });
    expect(result).toEqual({
      ...base,
      PORT: 3000,
      EXTRA_VAR: 'preserved',
      APP_NAME: 'base-nestjs-backend-mcp-db',
      APP_DESCRIPTION: '',
      APP_VERSION: '1.0.0',
      LOG_DIR: './logs',
      LOG_NAME: 'base-nestjs-backend-mcp-db',
      POSTGRES_PORT: 5432,
      POSTGRES_SSL: false,
      POSTGRES_POOL_MIN: 0,
      POSTGRES_POOL_MAX: 10,
      POSTGRES_IDLE_TIMEOUT: 30000,
      POSTGRES_CONNECTION_TIMEOUT: 5000,
      POSTGRES_QUERY_TIMEOUT: 10000,
    });
  });

  it('informa conjuntamente errores de configuración', () => {
    if (!validate) throw new Error('Missing validator');
    expect(() =>
      validate({
        ...base,
        PORT: -1,
        ENVIRONMENT: 'invalid',
        POSTGRES_HOST: undefined,
        POSTGRES_SSL: 'invalid',
      }),
    ).toThrow(
      /Config validation error:.*PORT.*ENVIRONMENT.*POSTGRES_HOST.*POSTGRES_SSL/,
    );
  });

  it.each([
    ['POSTGRES_HOST', undefined, '"POSTGRES_HOST" is required'],
    ['POSTGRES_PORT', 'invalid', '"POSTGRES_PORT" must be a number'],
    ['POSTGRES_SSL', 'invalid', '"POSTGRES_SSL" must be a boolean'],
  ] as const)('rechaza %s con valor %s', (key, value, message) => {
    if (!validate) throw new Error('Missing validator');
    expect(() => validate({ ...base, [key]: value })).toThrow(
      new Error(`Config validation error: ${message}`),
    );
  });

  it('registra su inicialización', () => {
    jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    new AppConfigModule().onModuleInit();
    expect(jest.mocked(Logger).log).toHaveBeenCalledWith(
      'AppConfigModule initialized',
    );
  });
});
