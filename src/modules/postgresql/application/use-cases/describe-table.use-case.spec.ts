import { DescribeTableUseCase } from './describe-table.use-case';
import type { PostgreSQLMetadataPort } from '../ports/postgresql-metadata.port';

describe('DescribeTableUseCase', () => {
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
  const useCase = new DescribeTableUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<PostgreSQLMetadataPort['describeTable']>> =
      [];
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
