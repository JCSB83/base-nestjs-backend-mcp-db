import { PostgresqlSqlValidatorAdapter } from './postgresql-sql-validator.adapter';

describe('PostgresqlSqlValidatorAdapter', () => {
  const validator = new PostgresqlSqlValidatorAdapter();
  it.each([
    'SELECT 1',
    'select * from public.items where id = $1',
    'SELECT a.id FROM items a JOIN details b ON a.id = b.id',
    'SELECT * FROM (SELECT 1 AS id) t',
    'WITH t AS (SELECT 1 AS id) SELECT * FROM t',
    'SELECT 1 UNION SELECT 2',
    'SELECT 1 UNION ALL SELECT 2',
    '-- comment\nSELECT 1 /* comment */;',
    "SELECT 'DELETE; DROP TABLE items' AS value",
    'SELECT COUNT(*) FROM items',
    'SELECT pg_catalog.lower(name) FROM items',
    "SELECT now(), date_trunc('day', now())",
  ])('accepts a supported read-only query: %s', (sql) => {
    expect(() => validator.validate(sql)).not.toThrow();
  });
  it.each([
    'count',
    'sum',
    'avg',
    'min',
    'max',
    'abs',
    'round',
    'ceil',
    'floor',
    'lower',
    'upper',
    'length',
    'trim',
    'concat',
    'substring',
    'date_trunc',
    'now',
  ])('allows the %s function', (name) => {
    const argument = name === 'substring' ? 'value FROM 1 FOR 2' : 'value';
    expect(() =>
      validator.validate(`SELECT ${name}(${argument}) FROM items`),
    ).not.toThrow();
  });
  it.each([
    ['', 'SQL query cannot be empty'],
    [' \n ', 'SQL query cannot be empty'],
    ['SELECT ' + ' '.repeat(16384), 'SQL query exceeds maximum length'],
    ['SELECT FROM', 'Invalid or unsupported SQL syntax'],
    ['-- only a comment', 'Invalid or unsupported SQL syntax'],
    ['SELECT 1; SELECT 2', 'Only one SQL statement is allowed'],
    ['SELECT pg_sleep(1)', 'SQL function is not allowed'],
    ['SELECT public.lower(name) FROM items', 'SQL function is not allowed'],
    [
      'SELECT * FROM items FOR UPDATE',
      'Locking and SELECT INTO are not allowed',
    ],
    [
      'WITH removed AS (DELETE FROM items RETURNING *) SELECT * FROM removed',
      'Write operations are not allowed',
    ],
  ])('rejects unsafe or invalid SQL: %s', (sql, message) => {
    expect(() => validator.validate(sql)).toThrow(message);
  });
  it.each([
    'INSERT INTO items VALUES (1)',
    'UPDATE items SET id = 2',
    'DELETE FROM items',
    'MERGE INTO items USING other ON items.id = other.id WHEN MATCHED THEN DELETE',
    'DROP TABLE items',
    'ALTER TABLE items ADD name text',
    'TRUNCATE items',
    'CREATE TABLE items (id int)',
    'SELECT 1; DROP TABLE items',
  ])('rejects a write operation: %s', (sql) => {
    expect(() => validator.validate(sql)).toThrow();
  });
  it('accepts the maximum SQL length', () => {
    expect(() => validator.validate('SELECT 1'.padEnd(16384))).not.toThrow();
  });

  it.each([
    'SELECT * FROM items WHERE EXISTS (SELECT pg_sleep(1))',
    'SELECT COUNT(pg_sleep(1)) FROM items',
    'SELECT 1 UNION SELECT pg_sleep(1)',
    'WITH t AS (SELECT pg_sleep(1)) SELECT * FROM t',
    'SELECT 1 /* harmless */; DELETE FROM items',
    'WITH t AS (UPDATE items SET id = 1 RETURNING *) SELECT * FROM t',
  ])(
    'rejects forbidden operations nested in read-only-looking SQL: %s',
    (sql) => {
      expect(() => validator.validate(sql)).toThrow();
    },
  );
  it.each([
    'SeLeCt COUNT(*) FROM items',
    "SELECT ';--/*DELETE*/' AS value",
    'SELECT /* SELECT 2; DELETE FROM items */ 1',
  ])('preserves safe case and literal handling: %s', (sql) => {
    expect(() => validator.validate(sql)).not.toThrow();
  });
});
