import { OracleSqlValidatorAdapter } from './oracle-sql-validator.adapter';

describe('OracleSqlValidatorAdapter', () => {
  const validator = new OracleSqlValidatorAdapter();
  it.each([
    'SELECT 1 FROM dual',
    'select * from items where id = :1',
    'SELECT a.id FROM items a JOIN details b ON a.id = b.id',
    'SELECT * FROM (SELECT 1 FROM dual)',
    'WITH t AS (SELECT 1 FROM dual) SELECT * FROM t',
    "SELECT 'it''s DELETE; @ -- /*' FROM dual",
    'SELECT COUNT(*), SUM(amount) FROM items',
  ])('accepts supported read-only SQL: %s', (sql) => {
    expect(() => validator.validate(sql)).not.toThrow();
  });
  it.each([
    ['', 'SQL query cannot be empty'],
    [' \n ', 'SQL query cannot be empty'],
    ['SELECT ' + ' '.repeat(16384), 'SQL query exceeds maximum length'],
    ['nonsense', 'Only read-only queries are allowed'],
    [
      'SELECT 1 FROM dual; SELECT 2 FROM dual',
      'Multiple SQL statements are not allowed',
    ],
    ['SELECT * FROM items@remote', 'Database links are not allowed'],
    [
      'SELECT DBMS_RANDOM.VALUE FROM dual',
      'Oracle system packages are not allowed',
    ],
    [
      "SELECT UTL_HTTP.REQUEST('url') FROM dual",
      'Oracle system packages are not allowed',
    ],
    [
      "SELECT q'[text]' FROM dual",
      'Alternative quoting syntax is not supported',
    ],
    [
      "SELECT Q'[text]' FROM dual",
      'Alternative quoting syntax is not supported',
    ],
    ['SELECT /* hint */ 1 FROM dual', 'SQL comments are not allowed'],
    ['SELECT 1 FROM dual -- comment', 'SQL comments are not allowed'],
    ['SELECT "name" FROM items', 'Quoted identifiers are not supported'],
    ["SELECT 'unclosed FROM dual", 'Unterminated SQL string'],
  ])('rejects unsafe or unsupported SQL: %s', (sql, message) => {
    expect(() => validator.validate(sql)).toThrow(message);
  });
  it.each([
    'INSERT',
    'UPDATE',
    'DELETE',
    'MERGE',
    'CREATE',
    'ALTER',
    'DROP',
    'TRUNCATE',
    'GRANT',
    'REVOKE',
    'COMMIT',
    'ROLLBACK',
    'SAVEPOINT',
    'EXECUTE',
    'EXEC',
    'CALL',
    'BEGIN',
    'DECLARE',
    'LOCK',
    'INTO',
    'NEXTVAL',
    'FUNCTION',
    'PROCEDURE',
  ])('rejects the forbidden %s keyword even in mixed case', (keyword) => {
    expect(() =>
      validator.validate(`SELECT ${keyword.toLowerCase()} FROM dual`),
    ).toThrow(`SQL keyword is not allowed: ${keyword}`);
    expect(() => validator.validate(`${keyword} items`)).toThrow(
      'Only read-only queries are allowed',
    );
  });
  it('accepts the maximum SQL length', () => {
    expect(() =>
      validator.validate('SELECT 1 FROM dual'.padEnd(16384)),
    ).not.toThrow();
  });
  // Known defects are executable expected-failure regressions, not accepted behavior.
  it.failing('rejects syntactically invalid SELECT statements [SQL-01]', () => {
    expect(() => validator.validate('SELECT FROM')).toThrow();
  });
  it.failing('rejects functions outside a read-only allowlist [SQL-02]', () => {
    expect(() =>
      validator.validate('SELECT app.mutate_data(1) FROM dual'),
    ).toThrow();
  });

  it.each([
    ['SELECT * FROM items FOR UPDATE', 'SQL keyword is not allowed: UPDATE'],
    ['SELECT 1 FROM dual;', 'Multiple SQL statements are not allowed'],
    [
      'WITH t AS (DELETE FROM items) SELECT * FROM t',
      'SQL keyword is not allowed: DELETE',
    ],
    [
      "SELECT COUNT(UTL_HTTP.REQUEST('example')) FROM dual",
      'Oracle system packages are not allowed',
    ],
    ['SELECT /*+ hint */ 1 FROM dual', 'SQL comments are not allowed'],
  ])('rejects nested or terminal unsafe constructs: %s', (sql, message) => {
    expect(() => validator.validate(sql)).toThrow(message);
  });
  it('allows forbidden words inside escaped string literals', () => {
    expect(() =>
      validator.validate("SELECT 'can''t UPDATE @db; DBMS_LOCK --' FROM dual"),
    ).not.toThrow();
  });
});
