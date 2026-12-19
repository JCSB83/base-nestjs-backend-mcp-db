import { ListConnectionsUseCase } from './list-connections.use-case';
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';

describe('ListConnectionsUseCase', () => {
  const port = {
    listConnections: jest.fn<
      ReturnType<OracleMetadataPort['listConnections']>,
      Parameters<OracleMetadataPort['listConnections']>
    >(),
    listSchemas: jest.fn<
      ReturnType<OracleMetadataPort['listSchemas']>,
      Parameters<OracleMetadataPort['listSchemas']>
    >(),
    listTables: jest.fn<
      ReturnType<OracleMetadataPort['listTables']>,
      Parameters<OracleMetadataPort['listTables']>
    >(),
    describeTable: jest.fn<
      ReturnType<OracleMetadataPort['describeTable']>,
      Parameters<OracleMetadataPort['describeTable']>
    >(),
  };
  const useCase = new ListConnectionsUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<OracleMetadataPort['listConnections']>> =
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
