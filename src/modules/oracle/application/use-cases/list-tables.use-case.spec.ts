import { ListTablesUseCase } from './list-tables.use-case';
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';

describe('ListTablesUseCase', () => {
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
  const useCase = new ListTablesUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<OracleMetadataPort['listTables']>> = [];
    port.listTables.mockResolvedValue(result);

    const actual = await useCase.execute('connection-a', 'public');

    expect(actual).toBe(result);
    expect(jest.mocked(port).listTables).toHaveBeenCalledTimes(1);
    expect(jest.mocked(port).listTables).toHaveBeenCalledWith(
      'connection-a',
      'public',
    );
  });
  it('propagates dependency failures without replacing the error', () => {
    const error = new Error('metadata unavailable');
    port.listTables.mockImplementation(() => {
      throw error;
    });
    expect(() => useCase.execute('connection-a', 'public')).toThrow(error);
  });
});
