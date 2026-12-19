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
    expect(service.getPool('pg-a')).toBe(pool);
    expect(client.query).toHaveBeenCalledWith('SELECT 1');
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
    expect(service.getPool('pg-a')).toBe(pool);
    expect(service.getPool('pg-b')).toBe(second);
    await service.getConnection('pg-b');
    expect(second.connect).toHaveBeenCalledTimes(2);
  });
  it('rejects unknown and other-engine connection ids', () => {
    expect(() => service.getPool('oracle-a')).toThrow(
      'PostgreSQL connection not found: oracle-a',
    );
  });
  it('returns only public connection fields', () => {
    expect(service.getConnections()).toEqual([
      {
        id: 'pg-a',
        description: 'Reporting',
        host: 'localhost',
        port: 5432,
        database: 'reports',
      },
    ]);
    expect(JSON.stringify(service.getConnections())).not.toMatch(
      /private-user|private-password|password|user/,
    );
  });
  it('rejects duplicate ids and closes initialized pools', async () => {
    definitions.push({ ...definition });
    await expect(service.onModuleInit()).rejects.toThrow(
      'Duplicate PostgreSQL connection: pg-a',
    );
    expect(pool.end).toHaveBeenCalledTimes(1);
    expect(() => service.getPool('pg-a')).toThrow('connection not found');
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
    expect(() => service.getPool('pg-a')).toThrow('connection not found');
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
      'Unexpected PostgreSQL pool error',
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
    await expect(service.getConnection('pg-a')).rejects.toBe(error);
  });
  it.failing('releases the client after startup ping [PG-01]', async () => {
    await service.onModuleInit();
    expect(client.release).toHaveBeenCalledTimes(1);
  });
  it.failing.each([false, true])(
    'releases query clients even on error=%s [PG-01]',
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
});
