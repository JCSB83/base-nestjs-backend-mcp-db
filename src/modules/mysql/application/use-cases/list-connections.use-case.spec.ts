import { ListConnectionsUseCase } from './list-connections.use-case';
import type { MysqlMetadataPort } from '../ports/mysql-metadata.port';

describe('ListConnectionsUseCase', () => {
  const port = {
    listConnections: jest.fn<
      ReturnType<MysqlMetadataPort['listConnections']>,
      Parameters<MysqlMetadataPort['listConnections']>
    >(),
    listSchemas: jest.fn<
      ReturnType<MysqlMetadataPort['listSchemas']>,
      Parameters<MysqlMetadataPort['listSchemas']>
    >(),
    listTables: jest.fn<
      ReturnType<MysqlMetadataPort['listTables']>,
      Parameters<MysqlMetadataPort['listTables']>
    >(),
    describeTable: jest.fn<
      ReturnType<MysqlMetadataPort['describeTable']>,
      Parameters<MysqlMetadataPort['describeTable']>
    >(),
  };
  const useCase = new ListConnectionsUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<MysqlMetadataPort['listConnections']>> =
      [];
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
