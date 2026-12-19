import type { PoolClient } from 'pg';
import { PostgreSQLQueryAdapter } from './postgresql-query.adapter';
import type { PostgreSQLService } from '../database/postgresql.service';
import type { PostgreSQLConfig } from '../../postgresql.config';

jest.mock('../../postgresql.config', () => ({ PostgreSQLConfig: class {} }));
jest.mock('../database/postgresql.service', () => ({
  PostgreSQLService: class {},
}));

describe('PostgreSQLQueryAdapter', () => {
  const client = { query: jest.fn(), release: jest.fn() };
  const database = { getConnection: jest.fn<Promise<PoolClient>, [string]>() };
  const adapter = new PostgreSQLQueryAdapter(
    database as unknown as PostgreSQLService,
    { maxRows: 25, queryTimeout: 1234 } as PostgreSQLConfig,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    database.getConnection.mockResolvedValue(client as unknown as PoolClient);
    client.query.mockResolvedValue({ rows: [{ id: 7 }] });
  });
  it('executes a limited parameterized query inside a read-only transaction', async () => {
    const rows = await adapter.executeQuery(
      'reporting',
      ' SELECT * FROM items WHERE id = $1; ',
      [7],
    );

    expect(rows).toEqual([{ id: 7 }]);
    expect(database.getConnection).toHaveBeenCalledWith('reporting');
    expect(client.query.mock.calls).toEqual([
      ['BEGIN READ ONLY'],
      ["SELECT set_config('statement_timeout', $1, true)", ['1234']],
      [
        'SELECT * FROM (SELECT * FROM items WHERE id = $1) AS mcp_result LIMIT 25',
        [7],
      ],
      ['COMMIT'],
    ]);
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith(false);
  });
  it('uses empty bind parameters when omitted', async () => {
    await adapter.executeQuery('reporting', 'SELECT 1');
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      'SELECT * FROM (SELECT 1) AS mcp_result LIMIT 25',
      [],
    );
  });
  it.each(['', 'SELECT FROM', 'SELECT 1; SELECT 2', 'DELETE FROM items'])(
    'rejects invalid SQL before acquiring a connection: %s',
    async (sql) => {
      await expect(adapter.executeQuery('reporting', sql)).rejects.toThrow();
      expect(database.getConnection).not.toHaveBeenCalled();
    },
  );
  it.each([1, 2, 3, 4])(
    'rolls back and releases when query step %i fails',
    async (step) => {
      const error = new Error('query failed');
      for (let i = 1; i < step; i++)
        client.query.mockResolvedValueOnce({ rows: [] });
      client.query.mockRejectedValueOnce(error);

      await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
        error,
      );

      expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
      expect(client.release).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledWith(false);
    },
  );
  it('destroys the client if rollback fails while preserving the original error', async () => {
    const error = new Error('query failed');
    client.query
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(new Error('rollback failed'));
    await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith(true);
  });
  it('propagates connection failures without attempting release', async () => {
    const error = new Error('connection failed');
    database.getConnection.mockRejectedValue(error);
    await expect(adapter.executeQuery('missing', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(client.release).not.toHaveBeenCalled();
  });
  it.failing(
    'executes a CTE accepted by the SQL validator [SQL-03]',
    async () => {
      await expect(
        adapter.executeQuery(
          'reporting',
          'WITH t AS (SELECT 1) SELECT * FROM t',
        ),
      ).resolves.toBeDefined();
    },
  );
});
