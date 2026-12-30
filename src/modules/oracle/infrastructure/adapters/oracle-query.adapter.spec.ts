import type { Connection } from 'oracledb';
import { OracleQueryAdapter } from './oracle-query.adapter';
import type { OracleService } from '../database/oracle.service';
import type { OracleConfig } from '../../oracle.config';

jest.mock('oracledb', () => ({ OUT_FORMAT_OBJECT: 4002 }));
jest.mock('../../oracle.config', () => ({ OracleConfig: class {} }));
jest.mock('../database/oracle.service', () => ({ OracleService: class {} }));

describe('OracleQueryAdapter', () => {
  const connection = { execute: jest.fn(), callTimeout: 0 };
  const service = { getConnectionInfo: jest.fn(), withConnection: jest.fn() };
  const validator = { validate: jest.fn() };
  const adapter = new OracleQueryAdapter(
    service as unknown as OracleService,
    { maxRows: 25, callTimeout: 1500 } as OracleConfig,
    validator,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    connection.callTimeout = 0;
    connection.execute.mockResolvedValue({ rows: [{ ID: 7 }] });
    service.withConnection.mockImplementation(
      async (_id: string, callback: (c: Connection) => Promise<unknown>) =>
        callback(connection as unknown as Connection),
    );
  });
  it('validates and forwards trimmed SQL, binds and execution limits', async () => {
    await expect(
      adapter.execute('db', ' SELECT :1 FROM dual ', [7]),
    ).resolves.toEqual({ rowCount: 1, rows: [{ ID: 7 }] });
    expect(service.getConnectionInfo).toHaveBeenCalledWith('db');
    expect(validator.validate).toHaveBeenCalledWith(' SELECT :1 FROM dual ');
    expect(validator.validate.mock.invocationCallOrder[0]).toBeLessThan(
      service.withConnection.mock.invocationCallOrder[0],
    );
    expect(service.withConnection).toHaveBeenCalledWith(
      'db',
      expect.any(Function),
    );
    expect(connection.callTimeout).toBe(1500);
    expect(connection.execute).toHaveBeenCalledWith(
      'SELECT :1 FROM dual',
      [7],
      { outFormat: 4002, maxRows: 25, autoCommit: false },
    );
  });
  it.each([{}, { rows: [] }])(
    'returns an empty result for %j and defaults binds',
    async (result) => {
      connection.execute.mockResolvedValue(result);
      await expect(
        adapter.execute('db', 'SELECT 1 FROM dual'),
      ).resolves.toEqual({ rows: [], rowCount: 0 });
      expect(connection.execute).toHaveBeenCalledWith(
        'SELECT 1 FROM dual',
        [],
        expect.any(Object),
      );
    },
  );
  it('forwards a CTE accepted by the injected validator', async () => {
    const sql = 'WITH t AS (SELECT 1 FROM dual) SELECT * FROM t';
    await expect(adapter.execute('db', sql)).resolves.toEqual({
      rowCount: 1,
      rows: [{ ID: 7 }],
    });
    expect(connection.execute).toHaveBeenCalledWith(
      sql,
      [],
      expect.any(Object),
    );
  });
  it.each(['registry', 'validation'])(
    'does not acquire after %s failure',
    async (stage) => {
      const error = new Error(stage);
      (stage === 'registry'
        ? service.getConnectionInfo
        : validator.validate
      ).mockImplementation(() => {
        throw error;
      });
      await expect(adapter.execute('db', 'SELECT 1 FROM dual')).rejects.toBe(
        error,
      );
      expect(service.withConnection).not.toHaveBeenCalled();
    },
  );
  it.each(['acquisition', 'execution'])(
    'propagates %s errors',
    async (stage) => {
      const error = new Error(stage);
      (stage === 'acquisition'
        ? service.withConnection
        : connection.execute
      ).mockRejectedValue(error);
      await expect(adapter.execute('db', 'SELECT 1 FROM dual')).rejects.toBe(
        error,
      );
    },
  );
});
