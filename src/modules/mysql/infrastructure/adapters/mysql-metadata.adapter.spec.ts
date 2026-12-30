import { MysqlMetadataAdapter } from './mysql-metadata.adapter';
import type { MysqlService } from '../database/mysql.service';

jest.mock('../database/mysql.service', () => ({ MysqlService: class {} }));

describe('MysqlMetadataAdapter', () => {
  const service = {
    getConnectionInfo: jest.fn(),
    getConnectionsInfo: jest.fn(),
    executeQuery: jest.fn(),
  };
  const adapter = new MysqlMetadataAdapter(service as unknown as MysqlService);
  beforeEach(() => {
    jest.resetAllMocks();
    service.getConnectionInfo.mockReturnValue({ id: 'db' });
    service.executeQuery.mockResolvedValue([]);
  });
  it('returns the public catalogue', () => {
    const rows = [{ id: 'db' }];
    service.getConnectionsInfo.mockReturnValue(rows);
    expect(adapter.listConnections()).toBe(rows);
    expect(service.getConnectionsInfo).toHaveBeenCalledWith();
  });
  it.each([undefined, []])(
    'lists schemas without restriction %j',
    async (allowedSchemas) => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas });
      const rows = [{ name: 'app' }, { name: 'private' }];
      service.executeQuery.mockResolvedValue(rows);
      await expect(adapter.listSchemas('db')).resolves.toBe(rows);
      expect(service.executeQuery).toHaveBeenCalledWith(
        'db',
        expect.stringContaining('information_schema.schemata'),
      );
    },
  );
  it('filters schemas case-sensitively', async () => {
    service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['app'] });
    service.executeQuery.mockResolvedValue([
      { name: 'app' },
      { name: 'APP' },
      { name: 'private' },
    ]);
    await expect(adapter.listSchemas('db')).resolves.toEqual([{ name: 'app' }]);
  });
  it('binds the normalized schema when listing tables', async () => {
    const rows = [{ name: 'items' }];
    service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['APP'] });
    service.executeQuery.mockResolvedValue(rows);
    await expect(adapter.listTables('db', ' APP ')).resolves.toBe(rows);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'db',
      expect.stringContaining('BINARY table_schema = ?'),
      ['APP'],
    );
  });
  it('binds trimmed case-sensitive identifiers and converts metadata flags', async () => {
    service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['app'] });
    service.executeQuery.mockResolvedValue([
      {
        name: 'id',
        nullable: 0,
        isAutoIncrement: 1,
        isGenerated: 0,
        defaultValue: null,
      },
      {
        name: 'label',
        nullable: 1,
        isAutoIncrement: 0,
        isGenerated: 1,
        defaultValue: 'x',
      },
    ]);
    await expect(
      adapter.describeTable('db', ' app ', ' Items '),
    ).resolves.toEqual([
      {
        name: 'id',
        nullable: false,
        isAutoIncrement: true,
        isGenerated: false,
        defaultValue: null,
      },
      {
        name: 'label',
        nullable: true,
        isAutoIncrement: false,
        isGenerated: true,
        defaultValue: 'x',
      },
    ]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'db',
      expect.stringContaining('BINARY table_name = ?'),
      ['app', 'Items'],
    );
  });
  it.each(['listTables', 'describeTable'] as const)(
    'denies unauthorized schemas before %s',
    async (method) => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['APP'] });
      await expect(adapter[method]('db', 'PRIVATE', 'items')).rejects.toThrow(
        'MySQL schema not allowed: PRIVATE',
      );
      expect(service.executeQuery).not.toHaveBeenCalled();
    },
  );
  it.each(['listSchemas', 'listTables', 'describeTable'] as const)(
    'propagates %s query errors',
    async (method) => {
      const error = new Error('query failed');
      service.executeQuery.mockRejectedValue(error);
      await expect(adapter[method]('db', 'APP', 'items')).rejects.toBe(error);
    },
  );
  it('propagates registry errors before executing SQL', async () => {
    const error = new Error('unknown connection');
    service.getConnectionInfo.mockImplementation(() => {
      throw error;
    });
    await expect(adapter.listSchemas('missing')).rejects.toBe(error);
    expect(service.executeQuery).not.toHaveBeenCalled();
  });
});
