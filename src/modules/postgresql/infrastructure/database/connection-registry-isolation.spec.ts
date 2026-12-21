import { Logger } from '@nestjs/common';
import { Pool } from 'pg';
import oracledb from 'oracledb';
import { PostgreSQLService } from './postgresql.service';
import { OracleService } from '../../../oracle/infrastructure/database/oracle.service';
import type { PostgreSQLConfig } from '../../postgresql.config';
import type { OracleConfig } from '../../../oracle/oracle.config';
import type { PostgreSQLConnection } from '../../domain/models/postgresql-connection.model';
import type { OracleConnection } from '../../../oracle/domain/models/oracle-connection.model';

jest.mock('pg', () => ({ Pool: jest.fn() }));
jest.mock('oracledb', () => ({
  createPool: jest.fn(),
  OUT_FORMAT_OBJECT: 4002,
}));
jest.mock('../../postgresql.config', () => ({ PostgreSQLConfig: class {} }));
jest.mock('../../../oracle/oracle.config', () => ({ OracleConfig: class {} }));

describe('Cross-engine connection registry isolation', () => {
  const pgDefinition: PostgreSQLConnection = {
    id: 'reporting',
    description: 'PostgreSQL reporting',
    host: 'pg.example',
    port: 5432,
    database: 'reports',
    user: 'pg-user',
    password: 'pg-secret',
    ssl: false,
    min: 0,
    max: 5,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 2000,
    statement_timeout: 3000,
    application_name: 'mcp',
    allowedSchemas: ['public'],
  };
  const oracleDefinition: OracleConnection = {
    id: 'reporting',
    description: 'Oracle reporting',
    connectString: 'oracle.example/service',
    user: 'oracle-user',
    password: 'oracle-secret',
    poolMin: 0,
    poolMax: 5,
    poolIncrement: 1,
    poolTimeout: 60,
    queueTimeout: 2000,
    queueMax: 10,
    callTimeout: 3000,
    allowedSchemas: ['APP'],
  };
  afterEach(() => jest.restoreAllMocks());

  it('routes an identical connection ID to separate driver pools and closes them independently', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const pgClient = {
      query: jest.fn().mockResolvedValue({ rows: [{ engine: 'pg' }] }),
      release: jest.fn(),
    };
    const oracleClient = {
      ping: jest.fn().mockResolvedValue(undefined),
      execute: jest.fn().mockResolvedValue({ rows: [{ engine: 'oracle' }] }),
      close: jest.fn().mockResolvedValue(undefined),
      callTimeout: 0,
    };
    const pgPool = {
      connect: jest.fn().mockResolvedValue(pgClient),
      on: jest.fn(),
      end: jest.fn().mockResolvedValue(undefined),
    };
    const oraclePool = {
      getConnection: jest.fn().mockResolvedValue(oracleClient),
      close: jest.fn().mockResolvedValue(undefined),
    };
    jest.mocked(Pool).mockReturnValue(pgPool as unknown as Pool);
    const createPool = oracledb.createPool as jest.MockedFunction<
      (options: oracledb.PoolAttributes) => Promise<oracledb.Pool>
    >;
    createPool.mockResolvedValue(oraclePool as unknown as oracledb.Pool);
    const postgresql = new PostgreSQLService({
      connections: [pgDefinition],
    } as PostgreSQLConfig);
    const oracle = new OracleService({
      connections: [oracleDefinition],
      mode: 'thin',
      maxRows: 10,
    } as OracleConfig);

    try {
      await postgresql.onModuleInit();
      await oracle.onModuleInit();
      const pgRows = await postgresql.executeQuery(
        'reporting',
        'SELECT $1',
        [1],
      );
      const oracleRows = await oracle.executeQuery(
        'reporting',
        'SELECT :1 FROM dual',
        [2],
      );
      await postgresql.onModuleDestroy();

      expect(pgRows).toEqual([{ engine: 'pg' }]);
      expect(oracleRows).toEqual([{ engine: 'oracle' }]);
      expect(pgClient.query).toHaveBeenLastCalledWith('SELECT $1', [1]);
      expect(oracleClient.execute).toHaveBeenCalledWith(
        'SELECT :1 FROM dual',
        [2],
        expect.objectContaining({ maxRows: 10 }),
      );
      expect(pgClient.release).toHaveBeenCalledTimes(2);
      expect(oracleClient.close).toHaveBeenCalledTimes(2);
      expect(oraclePool.close).not.toHaveBeenCalled();
      expect(postgresql.getConnectionsInfo()).toEqual([
        {
          id: 'reporting',
          description: pgDefinition.description,
          host: 'pg.example',
          port: 5432,
          database: 'reports',
          allowedSchemas: ['public'],
        },
      ]);
      expect(oracle.getConnectionsInfo()).toEqual([
        {
          id: 'reporting',
          description: oracleDefinition.description,
          connectString: oracleDefinition.connectString,
          allowedSchemas: ['APP'],
        },
      ]);
    } finally {
      await postgresql.onModuleDestroy();
      await oracle.onModuleDestroy();
    }
    expect(pgPool.end).toHaveBeenCalledTimes(1);
    expect(oraclePool.close).toHaveBeenCalledWith(10);
  });
});
