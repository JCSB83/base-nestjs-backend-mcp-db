import { ListSchemasUseCase } from './list-schemas.use-case';
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';

describe('ListSchemasUseCase', () => {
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
  const useCase = new ListSchemasUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<OracleMetadataPort['listSchemas']>> = [];
    port.listSchemas.mockResolvedValue(result);

    const actual = await useCase.execute('connection-a');

    expect(actual).toBe(result);
    expect(jest.mocked(port).listSchemas).toHaveBeenCalledTimes(1);
    expect(jest.mocked(port).listSchemas).toHaveBeenCalledWith('connection-a');
  });
  it('propagates dependency failures without replacing the error', async () => {
    const error = new Error('metadata unavailable');
    port.listSchemas.mockRejectedValue(error);
    await expect(useCase.execute('connection-a')).rejects.toBe(error);
  });
});
