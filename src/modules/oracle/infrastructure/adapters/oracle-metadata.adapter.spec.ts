import { OracleMetadataAdapter } from './oracle-metadata.adapter';
import type { OracleService } from '../database/oracle.service';

jest.mock('../database/oracle.service', () => ({ OracleService: class {} }));

describe('OracleMetadataAdapter', () => {
  const service = {
    executeQuery: jest.fn<
      Promise<Record<string, unknown>[]>,
      [string, string, unknown?]
    >(),
    getConnections: jest.fn(),
  };
  const adapter = new OracleMetadataAdapter(
    service as unknown as OracleService,
  );
  beforeEach(() => jest.resetAllMocks());
  it('returns the public connection catalogue', () => {
    const connections = [{ id: 'reporting', description: 'Reporting' }];
    service.getConnections.mockReturnValue(connections);
    expect(adapter.listConnections()).toBe(connections);
    expect(service.getConnections).toHaveBeenCalledWith();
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
});
