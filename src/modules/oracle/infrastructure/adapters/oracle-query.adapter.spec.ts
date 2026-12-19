import oracledb from 'oracledb';
import { OracleQueryAdapter } from './oracle-query.adapter';
import type { OracleService } from '../database/oracle.service';

jest.mock('oracledb', () => ({ OUT_FORMAT_OBJECT: 4002 }));
jest.mock('../database/oracle.service', () => ({ OracleService: class {} }));

describe('OracleQueryAdapter', () => {
  const connection = { execute: jest.fn(), close: jest.fn(), callTimeout: 500 };
  const service = {
    getConnection: jest.fn<Promise<typeof connection>, [string]>(),
  };
  const adapter = new OracleQueryAdapter(service as unknown as OracleService);
  beforeEach(() => {
    jest.resetAllMocks();
    connection.callTimeout = 500;
    service.getConnection.mockResolvedValue(connection);
    connection.execute.mockResolvedValue({ rows: [{ ID: 1 }] });
    connection.close.mockResolvedValue(undefined);
  });
  it('forwards positional binds, maps rows and closes the connection', async () => {
    const result = await adapter.execute(
      'oracle-a',
      ' select * from items where id = :1 ',
      [1],
    );
    expect(service.getConnection).toHaveBeenCalledWith('oracle-a');
    expect(connection.execute).toHaveBeenCalledWith(
      'select * from items where id = :1',
      [1],
      {
        outFormat: oracledb.OUT_FORMAT_OBJECT,
        maxRows: 1000,
        autoCommit: false,
      },
    );
    expect(result).toEqual({ rowCount: 1, rows: [{ ID: 1 }] });
    expect(connection.close).toHaveBeenCalledTimes(1);
  });
  it('returns an empty result when rows are absent', async () => {
    connection.execute.mockResolvedValue({});
    await expect(
      adapter.execute('oracle-a', 'SELECT 1 FROM dual'),
    ).resolves.toEqual({ rowCount: 0, rows: [] });
    expect(connection.execute).toHaveBeenCalledWith(
      'SELECT 1 FROM dual',
      [],
      expect.objectContaining({ autoCommit: false }),
    );
  });
  it.each(['', 'DELETE FROM items'])(
    'rejects non-SELECT input before acquiring a connection: %s',
    async (sql) => {
      await expect(adapter.execute('oracle-a', sql)).rejects.toThrow(
        'Only SELECT statements are allowed',
      );
      expect(service.getConnection).not.toHaveBeenCalled();
    },
  );
  it('closes the connection when execution fails', async () => {
    const error = new Error('query timeout');
    connection.execute.mockRejectedValue(error);
    await expect(
      adapter.execute('oracle-a', 'SELECT 1 FROM dual'),
    ).rejects.toBe(error);
    expect(connection.close).toHaveBeenCalledTimes(1);
  });
  it('propagates acquisition errors', async () => {
    const error = new Error('pool unavailable');
    service.getConnection.mockRejectedValue(error);
    await expect(
      adapter.execute('oracle-a', 'SELECT 1 FROM dual'),
    ).rejects.toBe(error);
    expect(connection.close).not.toHaveBeenCalled();
  });
  it.failing(
    'preserves the configured connection timeout [ORA-01]',
    async () => {
      await adapter.execute('oracle-a', 'SELECT 1 FROM dual');
      expect(connection.callTimeout).toBe(500);
    },
  );
  it.failing(
    'executes a CTE accepted by the SQL validator [SQL-03]',
    async () => {
      await expect(
        adapter.execute(
          'oracle-a',
          'WITH t AS (SELECT 1 FROM dual) SELECT * FROM t',
        ),
      ).resolves.toBeDefined();
    },
  );
});
