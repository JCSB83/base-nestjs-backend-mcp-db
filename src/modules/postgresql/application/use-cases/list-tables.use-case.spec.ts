import { ListTablesUseCase } from './list-tables.use-case';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';

describe('ListTablesUseCase', () => {
  const port = {
    listConnections: jest.fn<
      ReturnType<PostgreSQLMetadataPort['listConnections']>,
      Parameters<PostgreSQLMetadataPort['listConnections']>
    >(),
    listSchemas: jest.fn<
      ReturnType<PostgreSQLMetadataPort['listSchemas']>,
      Parameters<PostgreSQLMetadataPort['listSchemas']>
    >(),
    listTables: jest.fn<
      ReturnType<PostgreSQLMetadataPort['listTables']>,
      Parameters<PostgreSQLMetadataPort['listTables']>
    >(),
    describeTable: jest.fn<
      ReturnType<PostgreSQLMetadataPort['describeTable']>,
      Parameters<PostgreSQLMetadataPort['describeTable']>
    >(),
  };
  const useCase = new ListTablesUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<PostgreSQLMetadataPort['listTables']>> =
      [];
    port.listTables.mockResolvedValue(result);

    const actual = await useCase.execute('connection-a', 'public');

    expect(actual).toBe(result);
    expect(jest.mocked(port).listTables).toHaveBeenCalledTimes(1);
    expect(jest.mocked(port).listTables).toHaveBeenCalledWith(
      'connection-a',
      'public',
    );
  });
  it('propagates dependency failures without replacing the error', async () => {
    const error = new Error('metadata unavailable');
    port.listTables.mockRejectedValue(error);
    await expect(useCase.execute('connection-a', 'public')).rejects.toBe(error);
  });
});
