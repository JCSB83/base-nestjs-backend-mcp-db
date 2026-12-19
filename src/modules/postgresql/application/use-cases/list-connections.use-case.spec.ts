import { ListConnectionsUseCase } from './list-connections.use-case';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';

describe('ListConnectionsUseCase', () => {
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
  const useCase = new ListConnectionsUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<
      ReturnType<PostgreSQLMetadataPort['listConnections']>
    > = [];
    port.listConnections.mockReturnValue(result);

    const actual = await useCase.execute();

    expect(actual).toBe(result);
    expect(jest.mocked(port).listConnections).toHaveBeenCalledTimes(1);
    expect(jest.mocked(port).listConnections).toHaveBeenCalledWith();
  });
  it('propagates dependency failures without replacing the error', async () => {
    const error = new Error('metadata unavailable');
    port.listConnections.mockImplementation(() => {
      throw error;
    });
    await expect(useCase.execute()).rejects.toBe(error);
  });
});
