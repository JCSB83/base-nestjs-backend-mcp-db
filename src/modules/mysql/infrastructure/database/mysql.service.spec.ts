import { Logger } from '@nestjs/common';
import { createPool, Pool, PoolConnection } from 'mysql2/promise';
import { MysqlService } from './mysql.service';
import type { MysqlConfig } from '../../mysql.config';
import type { MysqlConnection } from '../../domain/models/mysql-connection.model';

jest.mock('mysql2/promise', () => ({ createPool: jest.fn() }));
jest.mock('../../mysql.config', () => ({ MysqlConfig: class {} }));

describe('MysqlService', () => {
  const definition: MysqlConnection = {
    id: 'db',
    engine: 'mysql',
    description: 'Reports',
    host: 'localhost',
    port: 3306,
    database: 'app',
    user: 'private-user',
    password: 'private-password',
    allowedSchemas: ['app'],
    connectionLimit: 5,
    maxIdle: 2,
    idleTimeout: 1000,
    connectTimeout: 2000,
    waitForConnections: true,
    queueLimit: 10,
  };
  const connection = { execute: jest.fn(), release: jest.fn() };
  const pool = { getConnection: jest.fn(), end: jest.fn() };
  let definitions: MysqlConnection[];
  let service: MysqlService;
  let errorLog: jest.SpyInstance;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    definitions = [{ ...definition, allowedSchemas: ['app'] }];
    service = new MysqlService({
      get connections() {
        return definitions;
      },
    } as MysqlConfig);
    jest.mocked(createPool).mockReturnValue(pool as unknown as Pool);
    pool.getConnection.mockResolvedValue(connection);
    pool.end.mockResolvedValue(undefined);
    connection.execute.mockResolvedValue([[{ id: 1 }], []]);
  });
  afterEach(() => jest.restoreAllMocks());
  it('creates the configured pool and releases its startup ping connection', async () => {
    await service.onModuleInit();
    expect(createPool).toHaveBeenCalledWith({
      host: 'localhost',
      port: 3306,
      database: 'app',
      user: 'private-user',
      password: 'private-password',
      connectionLimit: 5,
      maxIdle: 2,
      idleTimeout: 1000,
      connectTimeout: 2000,
      waitForConnections: true,
      queueLimit: 10,
    });
    expect(connection.execute).toHaveBeenCalledWith('SELECT 1', []);
    expect(connection.release).toHaveBeenCalledTimes(1);
    expect(service.getPoolMetrics()).toEqual([
      {
        connectionId: 'db',
        connectionsInUse: 0,
        connectionsPending: 0,
        poolMax: 5,
      },
    ]);
    await expect(service.ping('db')).resolves.toBe(true);
  });
  it('returns public information and defensive copies of allowed schemas', () => {
    const info = service.getConnectionInfo('db');
    expect(info).toEqual({
      id: 'db',
      engine: 'mysql',
      description: 'Reports',
      host: 'localhost',
      port: 3306,
      database: 'app',
      allowedSchemas: ['app'],
    });
    info.allowedSchemas?.push('private');
    expect(service.getConnectionInfo('db').allowedSchemas).toEqual(['app']);
    expect(service.getConnectionsInfo()).toEqual([
      service.getConnectionInfo('db'),
    ]);
    expect(JSON.stringify(service.getConnectionsInfo())).not.toMatch(
      /private-user|private-password|password/,
    );
    definitions[0].allowedSchemas = undefined;
    expect(service.getConnectionInfo('db').allowedSchemas).toBeUndefined();
    expect(() => service.getConnectionInfo('missing')).toThrow(
      'MySQL connection not found: missing',
    );
  });
  it('rejects unknown connections before acquiring anything', async () => {
    await expect(
      service.withConnection('missing', async () => 1),
    ).rejects.toThrow('MySQL connection not found: missing');
    expect(pool.getConnection).not.toHaveBeenCalled();
  });
  it('keeps different pools isolated', async () => {
    definitions.push({ ...definition, id: 'other', engine: 'mariadb' });
    const second = {
      getConnection: jest.fn().mockResolvedValue(connection),
      end: jest.fn(),
    };
    jest
      .mocked(createPool)
      .mockReturnValueOnce(pool as unknown as Pool)
      .mockReturnValueOnce(second as unknown as Pool);
    await service.onModuleInit();
    await service.executeQuery('other', 'SELECT 2');
    expect(pool.getConnection).toHaveBeenCalledTimes(1);
    expect(second.getConnection).toHaveBeenCalledTimes(2);
    expect(service.getPoolMetrics().map((item) => item.connectionId)).toEqual([
      'db',
      'other',
    ]);
  });
  it('cleans up after duplicate connection definitions', async () => {
    definitions.push({ ...definition });
    await expect(service.onModuleInit()).rejects.toThrow(
      'Duplicate MySQL connection: db',
    );
    expect(pool.end).toHaveBeenCalledTimes(1);
    expect(service.getPoolMetrics()).toEqual([]);
  });
  it.each(['acquisition', 'execution'])(
    'cleans up after startup %s failure',
    async (stage) => {
      const error = new Error(stage);
      (stage === 'acquisition'
        ? pool.getConnection
        : connection.execute
      ).mockRejectedValue(error);
      await expect(service.onModuleInit()).rejects.toBe(error);
      expect(pool.end).toHaveBeenCalledTimes(1);
      expect(connection.release).toHaveBeenCalledTimes(
        stage === 'acquisition' ? 0 : 1,
      );
      expect(service.getPoolMetrics()).toEqual([]);
    },
  );
  it('closes each pool only once and removes its metrics', async () => {
    await service.onModuleInit();
    await service.onModuleDestroy();
    await service.onModuleDestroy();
    expect(pool.end).toHaveBeenCalledTimes(1);
    expect(service.getPoolMetrics()).toEqual([]);
    await expect(service.ping('db')).rejects.toThrow('connection not found');
  });
  it.each([new Error('close failed'), 'close failed'])(
    'logs shutdown errors and continues with other pools: %s',
    async (error) => {
      definitions.push({ ...definition, id: 'other' });
      const second = {
        getConnection: jest.fn().mockResolvedValue(connection),
        end: jest.fn().mockResolvedValue(undefined),
      };
      jest
        .mocked(createPool)
        .mockReturnValueOnce(pool as unknown as Pool)
        .mockReturnValueOnce(second as unknown as Pool);
      await service.onModuleInit();
      pool.end.mockRejectedValue(error);
      await service.onModuleDestroy();
      expect(errorLog).toHaveBeenCalledWith(
        'Error closing MySQL pool: db',
        error instanceof Error ? error.stack : error,
      );
      expect(second.end).toHaveBeenCalledTimes(1);
      expect(service.getPoolMetrics()).toHaveLength(1);
      pool.end.mockResolvedValue(undefined);
      await service.onModuleDestroy();
      expect(service.getPoolMetrics()).toEqual([]);
    },
  );
  it('forwards immutable parameters and returns rows unchanged', async () => {
    await service.onModuleInit();
    const rows = [{ id: 7 }];
    connection.execute.mockResolvedValue([rows, []]);
    connection.release.mockClear();
    await expect(
      service.executeQuery('db', 'SELECT ? AS id', Object.freeze([7])),
    ).resolves.toBe(rows);
    expect(connection.execute).toHaveBeenLastCalledWith('SELECT ? AS id', [7]);
    expect(connection.release).toHaveBeenCalledTimes(1);
  });
  it('tracks pending acquisition and active callbacks until release', async () => {
    await service.onModuleInit();
    let acquire!: (value: PoolConnection) => void;
    let finish!: (value: number) => void;
    const acquired = new Promise<PoolConnection>((resolve) => {
      acquire = resolve;
    });
    const result = new Promise<number>((resolve) => {
      finish = resolve;
    });
    pool.getConnection.mockReturnValueOnce(acquired);
    const callback = jest.fn(() => {
      expect(service.getPoolMetrics()[0]).toEqual({
        connectionId: 'db',
        connectionsPending: 0,
        connectionsInUse: 1,
        poolMax: 5,
      });
      return result;
    });
    const operation = service.withConnection('db', callback);
    expect(service.getPoolMetrics()[0].connectionsPending).toBe(1);
    acquire(connection as unknown as PoolConnection);
    finish(42);
    await expect(operation).resolves.toBe(42);
    expect(callback).toHaveBeenCalledWith(connection);
    expect(service.getPoolMetrics()[0]).toEqual({
      connectionId: 'db',
      connectionsPending: 0,
      connectionsInUse: 0,
      poolMax: 5,
    });
  });
  it('decrements pending metrics after acquisition failure without releasing', async () => {
    await service.onModuleInit();
    connection.release.mockClear();
    const error = new Error('pool exhausted');
    pool.getConnection.mockRejectedValue(error);
    const callback = jest.fn();
    await expect(service.withConnection('db', callback)).rejects.toBe(error);
    expect(callback).not.toHaveBeenCalled();
    expect(connection.release).not.toHaveBeenCalled();
    expect(service.getPoolMetrics()[0].connectionsPending).toBe(0);
  });
  it('releases connections and resets metrics after callback failure', async () => {
    await service.onModuleInit();
    connection.release.mockClear();
    const error = new Error('query failed');
    await expect(
      service.withConnection('db', async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(connection.release).toHaveBeenCalledTimes(1);
    expect(service.getPoolMetrics()[0].connectionsInUse).toBe(0);
  });
  it('decrements active metrics even when release throws', async () => {
    await service.onModuleInit();
    const error = new Error('release failed');
    connection.release.mockImplementation(() => {
      throw error;
    });
    await expect(service.executeQuery('db', 'SELECT 1')).rejects.toBe(error);
    expect(service.getPoolMetrics()[0].connectionsInUse).toBe(0);
  });
});
