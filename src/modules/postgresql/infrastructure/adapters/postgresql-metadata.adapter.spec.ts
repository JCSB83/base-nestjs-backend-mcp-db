import { PostgreSQLMetadataAdapter } from './postgresql-metadata.adapter';
import type { PostgreSQLService } from '../database/postgresql.service';

jest.mock('../database/postgresql.service', () => ({
  PostgreSQLService: class {},
}));

describe('PostgreSQLMetadataAdapter', () => {
  const service = {
    executeQuery: jest.fn<
      Promise<Record<string, unknown>[]>,
      [string, string, unknown?]
    >(),
    getConnectionsInfo: jest.fn(),
    getConnectionInfo: jest.fn(),
  };
  const adapter = new PostgreSQLMetadataAdapter(
    service as unknown as PostgreSQLService,
  );
  beforeEach(() => {
    jest.resetAllMocks();
    service.getConnectionInfo.mockReturnValue({ id: 'reporting' });
  });
  it('returns the public connection catalogue', () => {
    const connections = [{ id: 'reporting', description: 'Reporting' }];
    service.getConnectionsInfo.mockReturnValue(connections);
    expect(adapter.listConnections()).toBe(connections);
    expect(service.getConnectionsInfo).toHaveBeenCalledWith();
  });
  it('lists schemas using the selected connection', async () => {
    service.executeQuery.mockResolvedValue([{ name: 'app', owner: 'owner' }]);
    await expect(adapter.listSchemas('reporting')).resolves.toEqual([
      { name: 'app', owner: 'owner' },
    ]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('information_schema.schemata'),
    );
  });
  it('binds schema names rather than interpolating input', async () => {
    const schema = "app' OR '1'='1";
    service.executeQuery.mockResolvedValue([
      { schema: 'app', name: 'items', type: 'BASE TABLE' },
    ]);
    const result = await adapter.listTables('reporting', schema);
    expect(result).toEqual([
      { schema: 'app', name: 'items', type: 'BASE TABLE' },
    ]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('table_schema = $1'),
      [schema],
    );
    const sql = service.executeQuery.mock.calls[0][1];
    expect(sql).not.toContain(schema);
  });
  it('maps column metadata and binds both identifiers', async () => {
    const columns = [
      {
        name: 'id',
        position: 1,
        dataType: 'integer',
        nullable: false,
        defaultValue: null,
      },
    ];
    service.executeQuery.mockResolvedValue(columns);
    await expect(
      adapter.describeTable('reporting', 'app', 'items'),
    ).resolves.toBe(columns);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('information_schema.columns'),
      ['app', 'items'],
    );
  });
  it.each(['listSchemas', 'listTables', 'describeTable'] as const)(
    'propagates %s errors',
    async (method) => {
      const error = new Error('database unavailable');
      service.executeQuery.mockRejectedValue(error);
      await expect(adapter[method]('reporting', 'app', 'items')).rejects.toBe(
        error,
      );
    },
  );

  it.each([undefined, []])(
    'allows metadata without a configured schema restriction: %j',
    async (allowedSchemas) => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas });
      service.executeQuery.mockResolvedValue([]);
      await expect(adapter.listTables('reporting', 'app')).resolves.toEqual([]);
      expect(service.getConnectionInfo).toHaveBeenCalledWith('reporting');
      expect(service.executeQuery).toHaveBeenCalledTimes(1);
    },
  );
  it.each(['listTables', 'describeTable'] as const)(
    'rejects denied schemas before querying in %s',
    async (method) => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['APP'] });
      await expect(
        adapter[method]('reporting', 'PRIVATE', 'items'),
      ).rejects.toThrow('PostgreSQL schema is not allowed: PRIVATE');
      expect(service.executeQuery).not.toHaveBeenCalled();
    },
  );
  it.each(['listTables', 'describeTable'] as const)(
    'accepts case-insensitive allowed schemas in %s',
    async (method) => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['aPp'] });
      service.executeQuery.mockResolvedValue([]);
      await expect(
        adapter[method]('reporting', 'app', 'items'),
      ).resolves.toEqual([]);
      expect(service.executeQuery).toHaveBeenCalledTimes(1);
    },
  );
  it('propagates registry errors before executing metadata SQL', async () => {
    const error = new Error('connection not found');
    service.getConnectionInfo.mockImplementation(() => {
      throw error;
    });
    await expect(adapter.listSchemas('missing')).rejects.toBe(error);
    expect(service.executeQuery).not.toHaveBeenCalled();
  });
  it.failing(
    'filters listed schemas against the connection allowlist [SCHEMA-01]',
    async () => {
      service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['APP'] });
      service.executeQuery.mockResolvedValue([
        { name: 'app', owner: 'owner' },
        { name: 'private', owner: 'owner' },
      ]);
      await expect(adapter.listSchemas('reporting')).resolves.toEqual([
        { name: 'app', owner: 'owner' },
      ]);
    },
  );
});
