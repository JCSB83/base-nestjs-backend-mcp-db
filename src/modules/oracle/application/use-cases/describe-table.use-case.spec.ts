import { DescribeTableUseCase } from './describe-table.use-case';
import type { OracleMetadataPort } from '../ports/oracle-metadata.port';

describe('DescribeTableUseCase', () => {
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
  const useCase = new DescribeTableUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<OracleMetadataPort['describeTable']>> = [];
    port.describeTable.mockResolvedValue(result);

    const actual = await useCase.execute('connection-a', 'public', 'items');

    expect(actual).toBe(result);
    expect(jest.mocked(port).describeTable).toHaveBeenCalledTimes(1);
    expect(jest.mocked(port).describeTable).toHaveBeenCalledWith(
      'connection-a',
      'public',
      'items',
    );
  });
  it('propagates dependency failures without replacing the error', async () => {
    const error = new Error('metadata unavailable');
    port.describeTable.mockRejectedValue(error);
    await expect(
      useCase.execute('connection-a', 'public', 'items'),
    ).rejects.toBe(error);
  });
});
