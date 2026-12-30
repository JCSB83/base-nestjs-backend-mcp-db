import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { OracleConfig, oracleConfigSchema } from './oracle.config';

jest.mock('node:fs', () => ({ readFileSync: jest.fn() }));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

describe('OracleConfig', () => {
  const getOrThrow = jest.fn();
  const get = jest.fn();
  const create = () =>
    new OracleConfig({ getOrThrow, get } as unknown as ConfigService);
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
    expect(config.connections).toEqual([
      { id: 'oracle-a' },
      { id: 'oracle-b' },
    ]);
    const copy = config.connections;
    copy.pop();
    expect(config.connections).toHaveLength(2);
  });
  it.each([
    ['maxRows', 'ORACLE_MAX_ROWS', 25],
    ['callTimeout', 'ORACLE_CALLTIMEOUT', 30000],
    ['mode', 'ORACLE_MODE', 'thick'],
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
  it('reads the optional Oracle client library directory', () => {
    const config = create();
    expect(config.oracleClienteLibDir).toBeUndefined();
    get.mockReturnValue('/client');
    expect(config.oracleClienteLibDir).toBe('/client');
    expect(get).toHaveBeenCalledWith('ORACLE_CLIENT_LIB_DIR');
  });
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
  it.failing.each([{}, { oracle: {} }, { oracle: [{ id: 'incomplete' }] }])(
    'rejects incomplete connection configuration at construction [CFG-01]: %j',
    (data) => {
      jest.mocked(readFileSync).mockReturnValue(JSON.stringify(data));
      expect(create).toThrow();
    },
  );
});

describe('oracleConfigSchema', () => {
  it('applies defaults to an empty configuration', () => {
    const result = oracleConfigSchema.validate({});
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual({
      CONNECTIONS_FILE: 'config/connections.json',
      ORACLE_MODE: 'thin',
      ORACLE_MAX_ROWS: 100,
      ORACLE_CALLTIMEOUT: 30000,
    });
  });
  it.each([0, -1, 1.5, 'invalid'])(
    'rejects invalid numeric limits: %s',
    (value) => {
      const keys = ['ORACLE_MAX_ROWS', 'ORACLE_CALLTIMEOUT'];
      for (const key of keys) {
        const { error } = oracleConfigSchema.validate({ [key]: value });
        expect(error?.details[0].path).toEqual([key]);
      }
    },
  );
  it('converts numeric strings and accepts the lower boundary', () => {
    const result = oracleConfigSchema.validate({ ORACLE_MAX_ROWS: '1' });
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual(
      expect.objectContaining({ ORACLE_MAX_ROWS: 1 }),
    );
  });
  it('uses defaults for empty numeric settings', () => {
    expect(oracleConfigSchema.validate({ ORACLE_MAX_ROWS: '' }).value).toEqual(
      expect.objectContaining({ ORACLE_MAX_ROWS: 100 }),
    );
  });
  it.each(['thin', 'thick'])('accepts mode %s', (mode) => {
    expect(
      oracleConfigSchema.validate({ ORACLE_MODE: mode }).error,
    ).toBeUndefined();
  });
  it('rejects an unknown driver mode', () => {
    expect(
      oracleConfigSchema.validate({ ORACLE_MODE: 'invalid' }).error?.details[0]
        .path,
    ).toEqual(['ORACLE_MODE']);
  });
});
