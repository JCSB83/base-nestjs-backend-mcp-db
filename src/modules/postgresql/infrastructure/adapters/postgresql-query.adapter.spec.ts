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
  const database = { getConnectionInfo: jest.fn(), withConnection: jest.fn() };
  const validator = { validate: jest.fn() };
  const adapter = new PostgreSQLQueryAdapter(
    database as unknown as PostgreSQLService,
    { maxRows: 25, queryTimeout: 1234 } as PostgreSQLConfig,
    validator,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    database.withConnection.mockImplementation(
      async (
        _id: string,
        callback: (connection: PoolClient) => Promise<unknown>,
      ) => callback(client as unknown as PoolClient),
    );
    client.query.mockResolvedValue({ rows: [{ id: 7 }] });
  });
  it('executes a limited parameterized query inside a read-only transaction', async () => {
    const rows = await adapter.executeQuery(
      'reporting',
      ' SELECT * FROM items WHERE id = $1; ',
      [7],
    );

    expect(rows).toEqual([{ id: 7 }]);
    expect(database.getConnectionInfo).toHaveBeenCalledWith('reporting');
    expect(database.withConnection).toHaveBeenCalledWith(
      'reporting',
      expect.any(Function),
    );
    expect(validator.validate).toHaveBeenCalledWith(
      ' SELECT * FROM items WHERE id = $1; ',
    );
    expect(client.query.mock.calls).toEqual([
      ['BEGIN READ ONLY'],
      ["SELECT set_config('statement_timeout', $1, true)", ['1234']],
      [
        'SELECT * FROM (SELECT * FROM items WHERE id = $1) AS mcp_result LIMIT 25',
        [7],
      ],
      ['COMMIT'],
    ]);
    expect(client.release).not.toHaveBeenCalled();
    // The service owns connection release.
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
      validator.validate.mockImplementation(() => {
        throw new Error('invalid SQL');
      });
      await expect(adapter.executeQuery('reporting', sql)).rejects.toThrow(
        'invalid SQL',
      );
      expect(database.withConnection).not.toHaveBeenCalled();
    },
  );
  it.each([1, 2, 3, 4])(
    'rolls back when query step %i fails and leaves release to the service',
    async (step) => {
      const error = new Error('query failed');
      for (let i = 1; i < step; i++)
        client.query.mockResolvedValueOnce({ rows: [] });
      client.query.mockRejectedValueOnce(error);

      await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
        error,
      );

      expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
      expect(client.release).not.toHaveBeenCalled();
      // The service owns connection release.
    },
  );
  it('preserves the original error if rollback fails', async () => {
    const error = new Error('query failed');
    client.query
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(new Error('rollback failed'));
    await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(client.release).not.toHaveBeenCalled();
    expect(client.query).toHaveBeenLastCalledWith('ROLLBACK');
  });
  it('propagates connection failures without attempting release', async () => {
    const error = new Error('connection failed');
    database.withConnection.mockRejectedValue(error);
    await expect(adapter.executeQuery('missing', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(client.release).not.toHaveBeenCalled();
  });
  it('executes a CTE accepted by the injected SQL validator', async () => {
    await expect(
      adapter.executeQuery('reporting', 'WITH t AS (SELECT 1) SELECT * FROM t'),
    ).resolves.toBeDefined();
  });
});
