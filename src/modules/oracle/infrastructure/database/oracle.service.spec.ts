import { Logger } from '@nestjs/common';
import oracledb from 'oracledb';
import { OracleService } from './oracle.service';
import type { OracleConfig } from '../../oracle.config';
import type { OracleConnection } from '../../domain/models/oracle-connection.model';

jest.mock('oracledb', () => ({
  createPool: jest.fn(),
  initOracleClient: jest.fn(),
  OUT_FORMAT_OBJECT: 4002,
}));
jest.mock('../../oracle.config', () => ({ OracleConfig: class {} }));

const createPool = oracledb.createPool as jest.MockedFunction<
  (attributes: oracledb.PoolAttributes) => Promise<oracledb.Pool>
>;

describe('OracleService connection registry', () => {
  const definition: OracleConnection = {
    id: 'oracle-a',
    description: 'Reporting',
    connectString: 'localhost/reports',
    user: 'private-user',
    password: 'private-password',
    poolMin: 0,
    poolMax: 5,
    poolIncrement: 1,
    poolTimeout: 60,
    callTimeout: 1500,
    queueTimeout: 5000,
    queueMax: 20,
  };
  const connection = {
    execute: jest.fn(),
    ping: jest.fn(),
    close: jest.fn(),
    callTimeout: 0,
  };
  const pool = {
    getConnection: jest.fn<Promise<typeof connection>, []>(),
    close: jest.fn(),
  };
  let definitions: OracleConnection[];
  let config: {
    connections: OracleConnection[];
    mode: string;
    oracleClienteLibDir: string | undefined;
    maxRows: number;
  };
  let service: OracleService;
  let errorLog: jest.SpyInstance;
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    definitions = [definition];
    config = {
      connections: definitions,
      mode: 'thin',
      oracleClienteLibDir: undefined,
      maxRows: 20,
    };
    service = new OracleService(config as OracleConfig);
    createPool.mockResolvedValue(pool as unknown as oracledb.Pool);
    pool.getConnection.mockResolvedValue(connection);
    pool.close.mockResolvedValue(undefined);
    connection.ping.mockResolvedValue(undefined);
    connection.close.mockResolvedValue(undefined);
    connection.execute.mockResolvedValue({ rows: [{ ID: 1 }] });
  });
  afterEach(() => jest.restoreAllMocks());
  it('creates a thin-mode pool and releases the ping connection', async () => {
    await service.onModuleInit();
    expect(oracledb.initOracleClient).not.toHaveBeenCalled();
    expect(oracledb.createPool).toHaveBeenCalledTimes(1);
    expect(oracledb.createPool).toHaveBeenCalledWith({
      user: definition.user,
      password: definition.password,
      connectString: definition.connectString,
      poolMin: 0,
      poolMax: 5,
      poolIncrement: 1,
      poolTimeout: 60,
      queueTimeout: 5000,
      queueMax: 20,
      enableStatistics: true,
    });
    expect(connection.callTimeout).toBe(1500);
    expect(connection.ping).toHaveBeenCalledTimes(1);
    expect(connection.close).toHaveBeenCalledTimes(1);
  });
  it.each([undefined, '/oracle/client'])(
    'initializes thick mode with library path %s',
    async (libDir) => {
      config.mode = 'thick';
      config.oracleClienteLibDir = libDir;
      await service.onModuleInit();
      expect(oracledb.initOracleClient).toHaveBeenCalledWith(
        libDir ? { libDir } : undefined,
      );
    },
  );
  it('separates pools by connection id', async () => {
    const second = {
      ...pool,
      getConnection: jest
        .fn<Promise<typeof connection>, []>()
        .mockResolvedValue(connection),
    };
    definitions.push({ ...definition, id: 'oracle-b', callTimeout: 2222 });
    createPool
      .mockResolvedValueOnce(pool as unknown as oracledb.Pool)
      .mockResolvedValueOnce(second as unknown as oracledb.Pool);
    await service.onModuleInit();
    await service.withConnection('oracle-a', async (connection) => connection);
    expect(pool.getConnection).toHaveBeenCalledTimes(2);

    await service.withConnection('oracle-b', async (connection) => connection);
    expect(connection.callTimeout).toBe(2222);
  });
  it('rejects unknown and other-engine connection ids', async () => {
    await expect(
      service.withConnection('pg-a', async (connection) => connection),
    ).rejects.toThrow('Oracle connection not found: pg-a');
  });
  it('returns public connection fields without credentials', () => {
    expect(service.getConnectionsInfo()).toEqual([
      {
        id: 'oracle-a',
        description: 'Reporting',
        connectString: 'localhost/reports',
      },
    ]);
    expect(JSON.stringify(service.getConnectionsInfo())).not.toMatch(
      /private-user|private-password|password|user/,
    );
  });
  it('rejects duplicate ids and cleans up pools', async () => {
    definitions.push({ ...definition });
    await expect(service.onModuleInit()).rejects.toThrow(
      'Duplicate Oracle connection: oracle-a',
    );
    expect(pool.close).toHaveBeenCalledWith(10);
  });
  it('cleans up previously initialized pools after pool creation fails', async () => {
    definitions.push({ ...definition, id: 'oracle-b' });
    const error = new Error('pool failed');
    createPool
      .mockResolvedValueOnce(pool as unknown as oracledb.Pool)
      .mockRejectedValueOnce(error);
    await expect(service.onModuleInit()).rejects.toBe(error);
    expect(pool.close).toHaveBeenCalledWith(10);
  });
  it('releases the connection and pool when startup ping fails', async () => {
    const error = new Error('ping failed');
    connection.ping.mockRejectedValue(error);
    await expect(service.onModuleInit()).rejects.toBe(error);
    expect(connection.close).toHaveBeenCalledTimes(1);
    expect(pool.close).toHaveBeenCalledWith(10);
  });
  it('closes and removes pools on shutdown', async () => {
    await service.onModuleInit();
    await service.onModuleDestroy();
    await service.onModuleDestroy();
    expect(pool.close).toHaveBeenCalledTimes(1);
    expect(pool.close).toHaveBeenCalledWith(10);
    await expect(
      service.withConnection('oracle-a', async (connection) => connection),
    ).rejects.toThrow('connection not found');
  });
  it('logs shutdown failures and continues closing other pools', async () => {
    const second = { ...pool, close: jest.fn().mockResolvedValue(undefined) };
    definitions.push({ ...definition, id: 'oracle-b' });
    createPool
      .mockResolvedValueOnce(pool as unknown as oracledb.Pool)
      .mockResolvedValueOnce(second as unknown as oracledb.Pool);
    await service.onModuleInit();
    const error = new Error('close failed');
    pool.close.mockRejectedValue(error);
    await service.onModuleDestroy();
    expect(errorLog).toHaveBeenCalledWith(
      'Error closing Oracle pool: oracle-a',
      error,
    );
    expect(second.close).toHaveBeenCalledWith(10);
  });
  it('executes named binds with configured limits and closes the connection', async () => {
    await service.onModuleInit();
    connection.close.mockClear();
    await expect(
      service.executeQuery('oracle-a', 'SELECT :id FROM dual', { id: 1 }),
    ).resolves.toEqual([{ ID: 1 }]);
    expect(connection.execute).toHaveBeenCalledWith(
      'SELECT :id FROM dual',
      { id: 1 },
      { outFormat: 4002, maxRows: 20, autoCommit: false },
    );
    expect(connection.close).toHaveBeenCalledTimes(1);
  });
  it('returns empty rows and default binds when omitted', async () => {
    await service.onModuleInit();
    connection.execute.mockResolvedValue({});
    await expect(
      service.executeQuery('oracle-a', 'SELECT 1 FROM dual'),
    ).resolves.toEqual([]);
    expect(connection.execute).toHaveBeenCalledWith(
      'SELECT 1 FROM dual',
      {},
      expect.objectContaining({ autoCommit: false }),
    );
  });
  it('closes connections after query failures', async () => {
    await service.onModuleInit();
    connection.close.mockClear();
    const error = new Error('timeout');
    connection.execute.mockRejectedValue(error);
    await expect(
      service.executeQuery('oracle-a', 'SELECT 1 FROM dual'),
    ).rejects.toBe(error);
    expect(connection.close).toHaveBeenCalledTimes(1);
  });
  it('propagates acquisition failures without closing an unacquired connection', async () => {
    await service.onModuleInit();
    connection.close.mockClear();
    const error = new Error('pool unavailable');
    pool.getConnection.mockRejectedValue(error);
    await expect(
      service.executeQuery('oracle-a', 'SELECT 1 FROM dual'),
    ).rejects.toBe(error);
    expect(connection.close).not.toHaveBeenCalled();
  });

  it('resolves public connection information without exposing pool credentials', () => {
    definitions.push({ ...definition, id: 'other', allowedSchemas: ['APP'] });
    expect(service.getConnectionInfo('other')).toEqual({
      id: 'other',
      description: definition.description,
      connectString: definition.connectString,
      allowedSchemas: ['APP'],
    });
    expect(() => service.getConnectionInfo('missing')).toThrow(
      'Oracle connection not found: missing',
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
      connectionsOpen: 7,
      connectionsInUse: 5,
      poolMin: 1,
      poolMax: 12,
    });
    await service.onModuleInit();

    const metrics = service.getPoolMetrics();

    expect(metrics).toEqual([
      {
        connectionId: 'oracle-a',
        connectionsOpen: 7,
        connectionsInUse: 5,
        connectionsIdle: 2,
        poolMin: 1,
        poolMax: 12,
      },
    ]);
    expect(JSON.stringify(metrics)).not.toMatch(
      /private-user|private-password/,
    );
  });

  it.each([false, true])(
    'releases clients when setting callTimeout fails even if close fails=%s',
    async (closeFails) => {
      await service.onModuleInit();
      const original = new Error('invalid timeout');
      const closeError = new Error('close failed');
      const rejectedConnection = {
        set callTimeout(_value: number) {
          throw original;
        },
        close: jest.fn<Promise<void>, []>(),
      };
      if (closeFails) rejectedConnection.close.mockRejectedValue(closeError);
      else rejectedConnection.close.mockResolvedValue(undefined);
      pool.getConnection.mockResolvedValue(
        rejectedConnection as unknown as typeof connection,
      );

      await expect(
        service.withConnection('oracle-a', async (connection) => connection),
      ).rejects.toBe(original);

      expect(rejectedConnection.close).toHaveBeenCalledTimes(1);
      if (closeFails)
        expect(errorLog).toHaveBeenCalledWith(
          'Error releasing Oracle connection: oracle-a',
          closeError,
        );
    },
  );
  it('does not create pools if thick client initialization fails', async () => {
    config.mode = 'thick';
    const error = new Error('client library missing');
    jest.mocked(oracledb.initOracleClient).mockImplementation(() => {
      throw error;
    });
    await expect(service.onModuleInit()).rejects.toBe(error);
    expect(createPool).not.toHaveBeenCalled();
  });
});
