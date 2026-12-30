import type { PoolConnection } from 'mysql2/promise';
import { MysqlQueryAdapter } from './mysql-query.adapter';
import type { MysqlService } from '../database/mysql.service';
import type { MysqlConfig } from '../../mysql.config';

jest.mock('../../mysql.config', () => ({ MysqlConfig: class {} }));
jest.mock('../database/mysql.service', () => ({ MysqlService: class {} }));

describe('MysqlQueryAdapter', () => {
  const connection = {
    query: jest.fn(),
    execute: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    destroy: jest.fn(),
  };
  const service = { getConnectionInfo: jest.fn(), withConnection: jest.fn() };
  const validator = { validate: jest.fn() };
  const adapter = new MysqlQueryAdapter(
    service as unknown as MysqlService,
    { maxRows: 25 } as MysqlConfig,
    validator,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    service.getConnectionInfo.mockReturnValue({ engine: 'mysql' });
    service.withConnection.mockImplementation(
      async (_id: string, callback: (c: PoolConnection) => Promise<unknown>) =>
        callback(connection as unknown as PoolConnection),
    );
    connection.execute.mockResolvedValue([[{ id: 7 }], []]);
  });
  it.each(['mysql', 'mariadb'])(
    'validates the %s dialect and executes a limited read-only transaction',
    async (engine) => {
      service.getConnectionInfo.mockReturnValue({ engine });
      const sql = ' SELECT * FROM items WHERE id = ?; ';
      const parameters = Object.freeze([7]);
      await expect(
        adapter.executeQuery('reporting', sql, parameters),
      ).resolves.toEqual([{ id: 7 }]);
      expect(service.getConnectionInfo).toHaveBeenCalledWith('reporting');
      expect(validator.validate).toHaveBeenCalledWith(sql, engine);
      expect(service.withConnection).toHaveBeenCalledWith(
        'reporting',
        expect.any(Function),
      );
      expect(connection.query).toHaveBeenCalledWith(
        'START TRANSACTION READ ONLY',
      );
      expect(connection.execute).toHaveBeenCalledWith(
        'SELECT * FROM (SELECT * FROM items WHERE id = ?) AS mcp_result LIMIT 25',
        [7],
      );
      expect(connection.commit).toHaveBeenCalledTimes(1);
      expect(connection.rollback).not.toHaveBeenCalled();
      expect(validator.validate.mock.invocationCallOrder[0]).toBeLessThan(
        service.withConnection.mock.invocationCallOrder[0],
      );
      expect(connection.query.mock.invocationCallOrder[0]).toBeLessThan(
        connection.execute.mock.invocationCallOrder[0],
      );
      expect(connection.execute.mock.invocationCallOrder[0]).toBeLessThan(
        connection.commit.mock.invocationCallOrder[0],
      );
    },
  );
  it('uses empty parameters by default', async () => {
    await adapter.executeQuery('reporting', 'SELECT 1');
    expect(connection.execute).toHaveBeenCalledWith(expect.any(String), []);
  });
  it.each(['query', 'execute', 'commit'] as const)(
    'rolls back after %s failure',
    async (method) => {
      const error = new Error('transaction failed');
      connection[method].mockRejectedValueOnce(error);
      await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
        error,
      );
      expect(connection.rollback).toHaveBeenCalledTimes(1);
      expect(connection.destroy).not.toHaveBeenCalled();
    },
  );
  it('destroys the connection if rollback fails and preserves the original error', async () => {
    const error = new Error('query failed');
    connection.execute.mockRejectedValue(error);
    connection.rollback.mockRejectedValue(new Error('rollback failed'));
    await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(connection.destroy).toHaveBeenCalledTimes(1);
  });
  it.each(['registry', 'validation'])(
    'does not acquire a connection after %s failure',
    async (stage) => {
      const error = new Error(stage);
      (stage === 'registry'
        ? service.getConnectionInfo
        : validator.validate
      ).mockImplementation(() => {
        throw error;
      });
      await expect(adapter.executeQuery('missing', 'SELECT 1')).rejects.toBe(
        error,
      );
      expect(service.withConnection).not.toHaveBeenCalled();
    },
  );
  it('propagates acquisition errors without rollback', async () => {
    const error = new Error('pool unavailable');
    service.withConnection.mockRejectedValue(error);
    await expect(adapter.executeQuery('reporting', 'SELECT 1')).rejects.toBe(
      error,
    );
    expect(connection.rollback).not.toHaveBeenCalled();
  });
});
