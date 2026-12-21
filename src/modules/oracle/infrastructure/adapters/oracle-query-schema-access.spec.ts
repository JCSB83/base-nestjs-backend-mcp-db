import { ExecuteQueryUseCase } from '../../application/use-cases/execute-query.use-case';
import { OracleQueryAdapter } from './oracle-query.adapter';
import { OracleSqlValidatorAdapter } from './oracle-sql-validator.adapter';
import type { OracleService } from '../database/oracle.service';

jest.mock('../database/oracle.service', () => ({ OracleService: class {} }));
jest.mock('oracledb', () => ({ OUT_FORMAT_OBJECT: 4002 }));

describe('Oracle public query schema access', () => {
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
      const adapter = new OracleQueryAdapter(
        service as unknown as OracleService,
      );
      const useCase = new ExecuteQueryUseCase(
        new OracleSqlValidatorAdapter(),
        adapter,
      );

      await expect(
        useCase.execute('restricted', 'SELECT * FROM PRIVATE.ITEMS'),
      ).rejects.toThrow(/schema is not allowed/);
    },
  );
});
