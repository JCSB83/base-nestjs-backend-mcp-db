import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import {
  MysqlConfig,
  postgresqlConfigSchema as mysqlConfigSchema,
} from './mysql.config';

jest.mock('node:fs', () => ({ readFileSync: jest.fn() }));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

describe('MysqlConfig', () => {
  const getOrThrow = jest.fn();
  const create = () =>
    new MysqlConfig({ getOrThrow } as unknown as ConfigService);
  beforeEach(() => {
    jest.resetAllMocks();
    getOrThrow.mockReturnValue('config/test-connections.json');
    jest
      .mocked(readFileSync)
      .mockReturnValue(
        JSON.stringify({ mysql: [{ id: 'db' }], oracle: [{ id: 'other' }] }),
      );
  });
  it('loads only mysql connections and returns a copy of the collection', () => {
    const config = create();
    expect(getOrThrow).toHaveBeenCalledWith('CONNECTIONS_FILE');
    expect(readFileSync).toHaveBeenCalledWith(
      resolve(process.cwd(), 'config/test-connections.json'),
      'utf8',
    );
    expect(config.connections).toEqual([{ id: 'db' }]);
    config.connections.pop();
    expect(config.connections).toHaveLength(1);
  });
  it.each([{}, { mysql: null }])(
    'defaults absent connection definitions to empty: %j',
    (data) => {
      jest.mocked(readFileSync).mockReturnValue(JSON.stringify(data));
      expect(create().connections).toEqual([]);
    },
  );
  it.each([
    ['maxRows', 'MYSQL_MAX_ROWS'],
    ['queryTimeout', 'MYSQL_QUERY_TIMEOUT'],
  ] as const)('reads %s from %s', (property, key) => {
    const config = create();
    getOrThrow.mockReturnValue(123);
    expect(config[property]).toBe(123);
    expect(getOrThrow).toHaveBeenLastCalledWith(key);
    const error = new Error('missing setting');
    getOrThrow.mockImplementation(() => {
      throw error;
    });
    expect(() => config[property]).toThrow(error);
  });
  it('propagates file, JSON and missing configuration errors', () => {
    const error = new Error('missing file');
    jest.mocked(readFileSync).mockImplementationOnce(() => {
      throw error;
    });
    expect(create).toThrow(error);
    jest.mocked(readFileSync).mockReturnValueOnce('{');
    expect(create).toThrow(SyntaxError);
    getOrThrow.mockImplementation(() => {
      throw error;
    });
    jest.mocked(readFileSync).mockClear();
    expect(create).toThrow(error);
    expect(readFileSync).not.toHaveBeenCalled();
  });
  it('applies schema defaults and coerces numeric values', () => {
    expect(mysqlConfigSchema.validate({}).value).toEqual({
      CONNECTIONS_FILE: 'config/connections.json',
      MYSQL_MAX_ROWS: 100,
      MYSQL_QUERY_TIMEOUT: 30000,
    });
    const result = mysqlConfigSchema.validate({
      MYSQL_MAX_ROWS: '1',
      MYSQL_QUERY_TIMEOUT: '',
    });
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual({
      CONNECTIONS_FILE: 'config/connections.json',
      MYSQL_MAX_ROWS: 1,
      MYSQL_QUERY_TIMEOUT: 30000,
    });
  });
  it.each([0, -1, 1.5, 'invalid', null])(
    'rejects invalid limits: %s',
    (value) => {
      for (const key of ['MYSQL_MAX_ROWS', 'MYSQL_QUERY_TIMEOUT']) {
        expect(
          mysqlConfigSchema.validate({ [key]: value }).error?.details[0].path,
        ).toEqual([key]);
      }
    },
  );
});
