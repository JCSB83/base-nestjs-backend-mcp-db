import { ExecuteQueryUseCase } from '../../application/use-cases/execute-query.use-case';
import { PostgreSQLQueryAdapter } from './postgresql-query.adapter';
import { PostgresqlSqlValidatorAdapter } from './postgresql-sql-validator.adapter';
import type { PostgreSQLService } from '../database/postgresql.service';
import type { PostgreSQLConfig } from '../../postgresql.config';

jest.mock('../database/postgresql.service', () => ({
  PostgreSQLService: class {},
}));
jest.mock('../../postgresql.config', () => ({ PostgreSQLConfig: class {} }));

describe('PostgreSQL public query schema access', () => {
  it.failing(
    'rejects SQL outside the connection allowlist [SCHEMA-02]',
    async () => {
      const client = {
        query: jest.fn().mockResolvedValue({ rows: [] }),
        release: jest.fn(),
        execute: jest.fn().mockResolvedValue({ rows: [] }),
        close: jest.fn().mockResolvedValue(undefined),
        callTimeout: 1000,
      };
      const service = {
        getConnectionInfo: jest
          .fn()
          .mockReturnValue({ id: 'restricted', allowedSchemas: ['APP'] }),
        getConnection: jest.fn().mockResolvedValue(client),
      };
      const adapter = new PostgreSQLQueryAdapter(
        service as unknown as PostgreSQLService,
        { maxRows: 10, queryTimeout: 1000 } as PostgreSQLConfig,
      );
      const useCase = new ExecuteQueryUseCase(
        new PostgresqlSqlValidatorAdapter(),
        adapter,
      );

      await expect(
        useCase.execute('restricted', 'SELECT * FROM PRIVATE.ITEMS'),
      ).rejects.toThrow(/schema is not allowed/);
    },
  );
});
