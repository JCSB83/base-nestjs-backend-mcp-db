import { MysqlSqlValidatorAdapter } from './mysql-sql-validator.adapter';

describe('MysqlSqlValidatorAdapter', () => {
  const validator = new MysqlSqlValidatorAdapter();
  it.each(['mysql', 'mariadb'] as const)(
    'supports read-only queries in %s',
    (engine) => {
      for (const sql of [
        'SELECT 1',
        'SELECT * FROM items WHERE id = ?',
        'SELECT a.id FROM items a JOIN details b ON a.id = b.id',
        'SELECT * FROM (SELECT 1 AS id) t',
        'SELECT COUNT(*), SUM(amount), AVG(amount), MIN(amount), MAX(amount) FROM items',
        "SELECT LOWER(name), COALESCE(name, 'unknown') FROM items",
        'SELECT 1 UNION SELECT 2',
        'SELECT 1;',
      ])
        expect(() => validator.validate(sql, engine)).not.toThrow();
    },
  );
  it.each([
    ['', 'cannot be empty'],
    ['   ', 'cannot be empty'],
    ['SELECT '.padEnd(16385), 'maximum length'],
    ['SELECT /* hint */ 1', 'comments'],
    ['SELECT 1 -- comment', 'comments'],
    ['SELECT 1 # comment', 'comments'],
    ['SELECT FROM', 'syntax'],
    ['SELECT 1; SELECT 2', 'one SQL statement'],
    ['DELETE FROM items', 'read-only'],
    ['UPDATE items SET id = 1', 'read-only'],
    ['SELECT * FROM items FOR UPDATE', 'Locking'],
    ['SELECT @user', 'variables'],
    ['SELECT SLEEP(1)', 'function is not allowed'],
    ["SELECT LOAD_FILE('/tmp/file')", 'function is not allowed'],
    ['SELECT app.custom_func(1)', 'Qualified SQL functions'],
    ["SELECT * FROM items INTO OUTFILE '/tmp/result'", 'SELECT INTO'],
  ])('rejects unsupported SQL (%s)', (sql, message) => {
    expect(() => validator.validate(sql)).toThrow(message);
  });
  it('accepts the exact SQL length boundary', () => {
    expect(() => validator.validate('SELECT 1'.padEnd(16384))).not.toThrow();
  });
  it('rejects forbidden functions nested inside allowed functions', () => {
    expect(() => validator.validate('SELECT ABS(SLEEP(1))')).toThrow(
      'function is not allowed',
    );
  });
});
