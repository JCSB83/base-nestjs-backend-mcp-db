import { MysqlSchemaNotAllowedException } from './mysql-schema-not-allowed.exception';

describe('MysqlSchemaNotAllowedException', () => {
  it('preserves Error identity and exposes a recognizable name and schema', () => {
    const error = new MysqlSchemaNotAllowedException('private');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(MysqlSchemaNotAllowedException);
    expect(error.name).toBe('MysqlSchemaNotAllowedException');
    expect(error.message).toBe('MySQL schema is not allowed: private');
  });
});
