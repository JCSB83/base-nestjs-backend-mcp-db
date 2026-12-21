import { OracleMetadataAdapter } from './oracle-metadata.adapter';
import type { OracleService } from '../database/oracle.service';

jest.mock('../database/oracle.service', () => ({ OracleService: class {} }));

describe('OracleMetadataAdapter', () => {
  const service = {
    executeQuery: jest.fn<
      Promise<Record<string, unknown>[]>,
      [string, string, unknown?]
    >(),
    getConnectionsInfo: jest.fn(),
    getConnectionInfo: jest.fn(),
  };
  const adapter = new OracleMetadataAdapter(
    service as unknown as OracleService,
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
    service.executeQuery.mockResolvedValue([{ SCHEMA_NAME: 'APP' }]);
    await expect(adapter.listSchemas('reporting')).resolves.toEqual([
      { name: 'APP' },
    ]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('ALL_TABLES'),
    );
  });
  it('binds schema names rather than interpolating input', async () => {
    const schema = "app' OR '1'='1";
    service.executeQuery.mockResolvedValue([{ TABLE_NAME: 'ITEMS' }]);
    const result = await adapter.listTables('reporting', schema);
    expect(result).toEqual([{ name: 'ITEMS' }]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('OWNER = :schema'),
      { schema: schema.toUpperCase() },
    );
    const sql = service.executeQuery.mock.calls[0][1];
    expect(sql).not.toContain(schema);
  });
  it('maps column metadata and binds both identifiers', async () => {
    service.executeQuery.mockResolvedValue([
      {
        COLUMN_NAME: 'ID',
        DATA_TYPE: 'NUMBER',
        DATA_LENGTH: 22,
        DATA_PRECISION: 10,
        DATA_SCALE: 0,
        NULLABLE: 'N',
      },
      {
        COLUMN_NAME: 'NAME',
        DATA_TYPE: 'VARCHAR2',
        DATA_LENGTH: 50,
        DATA_PRECISION: null,
        DATA_SCALE: null,
        NULLABLE: 'Y',
      },
    ]);
    await expect(
      adapter.describeTable('reporting', 'app', 'items'),
    ).resolves.toEqual([
      {
        name: 'ID',
        dataType: 'NUMBER',
        dataLength: 22,
        precision: 10,
        scale: 0,
        nullable: false,
      },
      {
        name: 'NAME',
        dataType: 'VARCHAR2',
        dataLength: 50,
        precision: null,
        scale: null,
        nullable: true,
      },
    ]);
    expect(service.executeQuery).toHaveBeenCalledWith(
      'reporting',
      expect.stringContaining('ALL_TAB_COLUMNS'),
      { schema: 'APP', tableName: 'ITEMS' },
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
      ).rejects.toThrow('Oracle schema is not allowed: PRIVATE');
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
  it('filters listed schemas against the connection allowlist', async () => {
    service.getConnectionInfo.mockReturnValue({ allowedSchemas: ['APP'] });
    service.executeQuery.mockResolvedValue([
      { SCHEMA_NAME: 'APP' },
      { SCHEMA_NAME: 'PRIVATE' },
    ]);
    await expect(adapter.listSchemas('reporting')).resolves.toEqual([
      { name: 'APP' },
    ]);
  });
});
