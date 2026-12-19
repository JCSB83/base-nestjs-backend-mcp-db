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
    getConnections: jest.fn(),
  };
  const adapter = new PostgreSQLMetadataAdapter(
    service as unknown as PostgreSQLService,
  );
  beforeEach(() => jest.resetAllMocks());
  it('returns the public connection catalogue', () => {
    const connections = [{ id: 'reporting', description: 'Reporting' }];
    service.getConnections.mockReturnValue(connections);
    expect(adapter.listConnections()).toBe(connections);
    expect(service.getConnections).toHaveBeenCalledWith();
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
});
