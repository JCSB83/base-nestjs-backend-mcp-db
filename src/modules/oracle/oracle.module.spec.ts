import { MetricsModule } from '@/modules/metrics/metrics.module';
import { MetricsMiddleware } from '@/modules/metrics/infrastructure/middleware/metrics.middleware';
import { MetricsService } from '@/modules/metrics/infrastructure/services/metrics.service';
import { Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { OracleModule } from './oracle.module';
import { OracleConfig } from './oracle.config';
import { OracleService } from './infrastructure/database/oracle.service';
import { OracleMetadataPort } from './application/ports/oracle-metadata.port';
import { OracleQueryPort } from './application/ports/oracle-query.port';
import { OracleSqlValidatorPort } from './application/ports/oracle-sql-validator.port';
import { ExecuteQueryUseCase } from './application/use-cases/execute-query.use-case';
import { ListConnectionsUseCase } from './application/use-cases/list-connections.use-case';
import { ListSchemasUseCase } from './application/use-cases/list-schemas.use-case';
import { ListTablesUseCase } from './application/use-cases/list-tables.use-case';
import { DescribeTableUseCase } from './application/use-cases/describe-table.use-case';

jest.mock('@nestjs/config', () => ({
  ConfigModule: class {},
  ConfigService: class {},
}));
jest.mock('oracledb', () => ({
  createPool: jest.fn(),
  OUT_FORMAT_OBJECT: 4002,
}));

describe('OracleModule dependency wiring', () => {
  let module: TestingModule;
  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [MetricsModule, OracleModule],
    })
      .overrideProvider(MetricsMiddleware)
      .useValue({})
      .overrideProvider(MetricsService)
      .useValue({ setGauge: jest.fn(), registerCollector: jest.fn() })
      .overrideProvider(OracleConfig)
      .useValue({ connections: [], maxRows: 10, queryTimeout: 1000 })
      .overrideProvider(OracleService)
      .useValue({
        getConnectionsInfo: jest.fn(),
        executeQuery: jest.fn(),
        getConnection: jest.fn<Promise<unknown>, [string]>(),
      })
      .compile();
  });
  afterEach(async () => {
    await module?.close();
    jest.restoreAllMocks();
  });
  it('wires metadata use cases to the metadata port', async () => {
    const metadata = module.get(OracleMetadataPort);
    const listConnections = jest
      .spyOn(metadata, 'listConnections')
      .mockReturnValue([]);
    const listSchemas = jest
      .spyOn(metadata, 'listSchemas')
      .mockResolvedValue([]);
    const listTables = jest.spyOn(metadata, 'listTables').mockResolvedValue([]);
    const describeTable = jest
      .spyOn(metadata, 'describeTable')
      .mockResolvedValue([]);
    await module.get(ListConnectionsUseCase).execute();
    await module.get(ListSchemasUseCase).execute('a');
    await module.get(ListTablesUseCase).execute('a', 'app');
    await module.get(DescribeTableUseCase).execute('a', 'app', 'items');
    expect(listConnections).toHaveBeenCalledWith();
    expect(listSchemas).toHaveBeenCalledWith('a');
    expect(listTables).toHaveBeenCalledWith('a', 'app');
    expect(describeTable).toHaveBeenCalledWith('a', 'app', 'items');
  });
  it('wires validation before the query port', async () => {
    const validate = jest.spyOn(module.get(OracleSqlValidatorPort), 'validate');
    const execute = jest
      .spyOn(module.get(OracleQueryPort), 'execute')
      .mockResolvedValue({ rowCount: 0, rows: [] });
    await module.get(ExecuteQueryUseCase).execute('a', 'SELECT 1', []);
    expect(validate).toHaveBeenCalledWith('SELECT 1');
    expect(execute).toHaveBeenCalledWith('a', 'SELECT 1', []);
    expect(validate.mock.invocationCallOrder[0]).toBeLessThan(
      execute.mock.invocationCallOrder[0],
    );
  });
  it('logs module initialization', () => {
    const log = jest.spyOn(Logger, 'log').mockImplementation(() => undefined);
    module.get(OracleModule).onModuleInit();
    expect(log).toHaveBeenCalledWith('OracleModule initialized');
  });
});
