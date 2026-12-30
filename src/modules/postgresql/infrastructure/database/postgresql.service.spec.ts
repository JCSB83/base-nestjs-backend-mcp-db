import { Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { PostgreSQLService } from './postgresql.service';
import type { PostgreSQLConfig } from '../../postgresql.config';
import type { PostgreSQLConnection } from '../../domain/models/postgresql-connection.model';

jest.mock('pg', () => ({ Pool: jest.fn() }));
jest.mock('../../postgresql.config', () => ({ PostgreSQLConfig: class {} }));

describe('PostgreSQLService connection registry', () => {
  const definition: PostgreSQLConnection = {
    id: 'pg-a',
    description: 'Reporting',
    host: 'localhost',
    port: 5432,
    database: 'reports',
    user: 'private-user',
    password: 'private-password',
    ssl: false,
    min: 0,
    max: 5,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 2000,
    statement_timeout: 3000,
    application_name: 'mcp',
  };
  const client = { query: jest.fn(), release: jest.fn() };
  const pool = {
    connect: jest.fn(),
    end: jest.fn(),
    on: jest.fn<void, [string, (error: Error) => void]>(),
  };
  let definitions: PostgreSQLConnection[];
  let service: PostgreSQLService;
  let errorLog: jest.SpyInstance;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    definitions = [definition];
    service = new PostgreSQLService({
      get connections() {
        return definitions;
      },
    } as PostgreSQLConfig);
    jest.mocked(Pool).mockReturnValue(pool as unknown as Pool);
    pool.connect.mockResolvedValue(client);
    pool.end.mockResolvedValue(undefined);
    client.query.mockResolvedValue({ rows: [{ id: 1 }] });
  });
  afterEach(() => jest.restoreAllMocks());
  it('creates a pool using all connection settings and verifies connectivity', async () => {
    await service.onModuleInit();
    const settings = {
      host: definition.host,
      port: definition.port,
      database: definition.database,
      user: definition.user,
      password: definition.password,
      ssl: definition.ssl,
      min: definition.min,
      max: definition.max,
      idleTimeoutMillis: definition.idleTimeoutMillis,
      connectionTimeoutMillis: definition.connectionTimeoutMillis,
      statement_timeout: definition.statement_timeout,
      application_name: definition.application_name,
    };
    expect(Pool).toHaveBeenCalledTimes(1);
    expect(Pool).toHaveBeenCalledWith(settings);
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).resolves.toBe(client);
    expect(client.query).toHaveBeenCalledWith('SELECT 1', []);
    expect(pool.on).toHaveBeenCalledWith('error', expect.any(Function));
  });
  it('keeps pools separated by connection id', async () => {
    const second = { ...pool, connect: jest.fn().mockResolvedValue(client) };
    definitions.push({ ...definition, id: 'pg-b' });
    jest
      .mocked(Pool)
      .mockReturnValueOnce(pool as unknown as Pool)
      .mockReturnValueOnce(second as unknown as Pool);
    await service.onModuleInit();
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).resolves.toBe(client);
    expect(pool.connect).toHaveBeenCalledTimes(2);
    await service.withConnection('pg-b', async (connection) => connection);
    expect(second.connect).toHaveBeenCalledTimes(2);
  });
  it('rejects unknown and other-engine connection ids', async () => {
    await expect(
      service.withConnection('oracle-a', async (connection) => connection),
    ).rejects.toThrow('PostgreSQL connection not found: oracle-a');
  });
  it('returns only public connection fields', () => {
    expect(service.getConnectionsInfo()).toEqual([
      {
        id: 'pg-a',
        description: 'Reporting',
        host: 'localhost',
        port: 5432,
        database: 'reports',
      },
    ]);
    expect(JSON.stringify(service.getConnectionsInfo())).not.toMatch(
      /private-user|private-password|password|user/,
    );
  });
  it('rejects duplicate ids and closes initialized pools', async () => {
    definitions.push({ ...definition });
    await expect(service.onModuleInit()).rejects.toThrow(
      'Duplicate PostgreSQL connection: pg-a',
    );
    expect(pool.end).toHaveBeenCalledTimes(1);
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).rejects.toThrow('connection not found');
  });
  it('cleans up after a failed startup ping', async () => {
    const error = new Error('ping failed');
    client.query.mockRejectedValue(error);
    await expect(service.onModuleInit()).rejects.toBe(error);
    expect(pool.end).toHaveBeenCalledTimes(1);
  });
  it('closes and removes pools on shutdown', async () => {
    await service.onModuleInit();
    await service.onModuleDestroy();
    await service.onModuleDestroy();
    expect(pool.end).toHaveBeenCalledTimes(1);
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).rejects.toThrow('connection not found');
  });
  it('logs close errors and continues closing other pools', async () => {
    const second = { ...pool, end: jest.fn().mockResolvedValue(undefined) };
    definitions.push({ ...definition, id: 'pg-b' });
    jest
      .mocked(Pool)
      .mockReturnValueOnce(pool as unknown as Pool)
      .mockReturnValueOnce(second as unknown as Pool);
    await service.onModuleInit();
    const error = new Error('close failed');
    pool.end.mockRejectedValue(error);
    await service.onModuleDestroy();
    expect(errorLog).toHaveBeenCalledWith(
      'Error closing PostgreSQL pool: pg-a',
      error,
    );
    expect(second.end).toHaveBeenCalledTimes(1);
  });
  it('logs asynchronous pool errors', async () => {
    await service.onModuleInit();
    const callback = pool.on.mock.calls[0][1];
    const error = new Error('pool error');
    callback(error);
    expect(errorLog).toHaveBeenCalledWith(
      'Unexpected PostgreSQL pool error: pg-a',
      error.stack,
    );
  });
  it('executes parameterized queries and returns rows', async () => {
    await service.onModuleInit();
    client.query.mockClear();
    await expect(
      service.executeQuery('pg-a', 'SELECT $1 AS id', [1]),
    ).resolves.toEqual([{ id: 1 }]);
    expect(client.query).toHaveBeenCalledTimes(1);
    expect(client.query).toHaveBeenCalledWith('SELECT $1 AS id', [1]);
    await service.executeQuery('pg-a', 'SELECT 1');
    expect(client.query).toHaveBeenLastCalledWith('SELECT 1', []);
  });
  it('propagates connection acquisition failures', async () => {
    await service.onModuleInit();
    const error = new Error('pool exhausted');
    pool.connect.mockRejectedValue(error);
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).rejects.toBe(error);
  });
  it('releases the client after startup ping', async () => {
    await service.onModuleInit();
    expect(client.release).toHaveBeenCalledTimes(1);
  });
  it.each([false, true])(
    'releases query clients even on error=%s',
    async (fails) => {
      await service.onModuleInit();
      client.release.mockClear();
      if (fails) client.query.mockRejectedValue(new Error('query failed'));
      if (fails)
        await expect(service.executeQuery('pg-a', 'SELECT 1')).rejects.toThrow(
          'query failed',
        );
      else await service.executeQuery('pg-a', 'SELECT 1');
      expect(client.release).toHaveBeenCalledTimes(1);
    },
  );

  it('resolves public connection information without exposing pool credentials', () => {
    definitions.push({ ...definition, id: 'other', allowedSchemas: ['APP'] });
    expect(service.getConnectionInfo('other')).toEqual({
      id: 'other',
      description: definition.description,
      host: definition.host,
      port: definition.port,
      database: definition.database,
      allowedSchemas: ['APP'],
    });
    expect(() => service.getConnectionInfo('missing')).toThrow(
      'PostgreSQL connection not found: missing',
    );
    expect(JSON.stringify(service.getConnectionInfo('other'))).not.toMatch(
      /private-user|private-password/,
    );
  });
  it('returns no pool metrics before initialization or after shutdown', async () => {
    expect(service.getPoolMetrics()).toEqual([]);
    await service.onModuleInit();
    await service.onModuleDestroy();
    expect(service.getPoolMetrics()).toEqual([]);
  });
  it('reports metrics for each registered pool without credentials', async () => {
    Object.assign(pool, {
      totalCount: 7,
      idleCount: 2,
      waitingCount: 3,
      options: { min: 1, max: 12 },
    });
    await service.onModuleInit();

    const metrics = service.getPoolMetrics();

    expect(metrics).toEqual([
      {
        connectionId: 'pg-a',
        connectionsOpen: 7,
        connectionsInUse: 5,
        connectionsIdle: 2,
        poolMin: 1,
        poolMax: 12,
        connectionsWaiting: 3,
      },
    ]);
    expect(JSON.stringify(metrics)).not.toMatch(
      /private-user|private-password/,
    );
  });

  it('uses documented pool metric defaults when options are absent', async () => {
    Object.assign(pool, {
      totalCount: 0,
      idleCount: 0,
      waitingCount: 0,
      options: {},
    });
    await service.onModuleInit();
    expect(service.getPoolMetrics()).toEqual([
      {
        connectionId: 'pg-a',
        connectionsOpen: 0,
        connectionsInUse: 0,
        connectionsIdle: 0,
        connectionsWaiting: 0,
        poolMin: 0,
        poolMax: 10,
      },
    ]);
  });
  it('releases a failed startup ping before closing its pool', async () => {
    client.query.mockRejectedValue(new Error('ping failed'));
    await expect(service.onModuleInit()).rejects.toThrow('ping failed');
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release.mock.invocationCallOrder[0]).toBeLessThan(
      pool.end.mock.invocationCallOrder[0],
    );
  });
});
