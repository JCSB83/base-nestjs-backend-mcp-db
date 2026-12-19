import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { PostgreSQLConfig, postgresqlConfigSchema } from './postgresql.config';

jest.mock('node:fs', () => ({ readFileSync: jest.fn() }));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

describe('PostgreSQLConfig', () => {
  const getOrThrow = jest.fn();
  const get = jest.fn();
  const create = () =>
    new PostgreSQLConfig({ getOrThrow, get } as unknown as ConfigService);
  beforeEach(() => {
    jest.resetAllMocks();
    getOrThrow.mockReturnValue('config/test-connections.json');
    jest.mocked(readFileSync).mockReturnValue(
      JSON.stringify({
        postgresql: [{ id: 'pg-a' }, { id: 'pg-b' }],
        oracle: [{ id: 'oracle-a' }, { id: 'oracle-b' }],
      }),
    );
  });
  it('loads only its engine connections from the resolved JSON file', () => {
    const config = create();
    expect(readFileSync).toHaveBeenCalledWith(
      resolve(process.cwd(), 'config/test-connections.json'),
      'utf8',
    );
    expect(getOrThrow).toHaveBeenCalledWith('CONNECTIONS_FILE');
    expect(config.connections).toEqual([{ id: 'pg-a' }, { id: 'pg-b' }]);
    const copy = config.connections;
    copy.pop();
    expect(config.connections).toHaveLength(2);
  });
  it.each([
    ['maxRows', 'POSTGRES_MAX_ROWS', 25],
    ['queryTimeout', 'POSTGRES_QUERY_TIMEOUT', 2000],
  ] as const)(
    'resolves %s using its configuration key',
    (property, key, value) => {
      const config = create();
      getOrThrow.mockReturnValue(value);
      expect(config[property]).toBe(value);
      expect(getOrThrow).toHaveBeenLastCalledWith(key);
      const error = new Error('missing setting');
      getOrThrow.mockImplementation(() => {
        throw error;
      });
      expect(() => config[property]).toThrow(error);
    },
  );

  it('propagates missing file and malformed JSON errors', () => {
    const error = new Error('file missing');
    jest.mocked(readFileSync).mockImplementationOnce(() => {
      throw error;
    });
    expect(create).toThrow(error);
    jest.mocked(readFileSync).mockReturnValueOnce('{');
    expect(create).toThrow(SyntaxError);
  });
  it('propagates a missing file configuration value', () => {
    getOrThrow.mockImplementation(() => {
      throw new Error('missing CONNECTIONS_FILE');
    });
    expect(create).toThrow('missing CONNECTIONS_FILE');
    expect(readFileSync).not.toHaveBeenCalled();
  });
  it.failing.each([
    {},
    { postgresql: {} },
    { postgresql: [{ id: 'incomplete' }] },
  ])(
    'rejects incomplete connection configuration at construction [CFG-01]: %j',
    (data) => {
      jest.mocked(readFileSync).mockReturnValue(JSON.stringify(data));
      expect(create).toThrow();
    },
  );
});

describe('postgresqlConfigSchema', () => {
  it('applies defaults to an empty configuration', () => {
    const result = postgresqlConfigSchema.validate({});
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual({
      CONNECTIONS_FILE: 'config/connections.json',
      POSTGRES_MAX_ROWS: 100,
      POSTGRES_QUERY_TIMEOUT: 30000,
    });
  });
  it.each([0, -1, 1.5, 'invalid'])(
    'rejects invalid numeric limits: %s',
    (value) => {
      const keys = ['POSTGRES_MAX_ROWS', 'POSTGRES_QUERY_TIMEOUT'];
      for (const key of keys) {
        const { error } = postgresqlConfigSchema.validate({ [key]: value });
        expect(error?.details[0].path).toEqual([key]);
      }
    },
  );
  it('converts numeric strings and accepts the lower boundary', () => {
    const result = postgresqlConfigSchema.validate({ POSTGRES_MAX_ROWS: '1' });
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual(
      expect.objectContaining({ POSTGRES_MAX_ROWS: 1 }),
    );
  });
  it('uses defaults for empty numeric settings', () => {
    expect(
      postgresqlConfigSchema.validate({ POSTGRES_MAX_ROWS: '' }).value,
    ).toEqual(expect.objectContaining({ POSTGRES_MAX_ROWS: 100 }));
  });
});
