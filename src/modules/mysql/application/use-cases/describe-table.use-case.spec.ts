import { DescribeTableUseCase } from './describe-table.use-case';
import type { MysqlMetadataPort } from '../ports/mysql-metadata.port';

describe('DescribeTableUseCase', () => {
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
  const useCase = new DescribeTableUseCase(port);
  beforeEach(() => jest.resetAllMocks());
  it('delegates exact connection and metadata arguments and returns the result', async () => {
    const result: Awaited<ReturnType<MysqlMetadataPort['describeTable']>> = [];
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
