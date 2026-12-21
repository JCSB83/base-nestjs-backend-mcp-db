import { PostgreSQLSchemaAccessPolicy } from './postgresql-schema-access.policy';
import { PostgreSQLSchemaNotAllowedException } from '../exceptions/postgresql-schema-not-allowed.exception';

describe('PostgreSQLSchemaAccessPolicy', () => {
  it.each(['app', 'APP', 'aPp'])(
    'allows configured schemas regardless of case: %s',
    (schema) => {
      const policy = new PostgreSQLSchemaAccessPolicy(['App']);
      expect(policy.isAllowed(schema)).toBe(true);
      expect(() => policy.assertAllowed(schema)).not.toThrow();
    },
  );
  it.each(['', 'other', 'app.extra', 'app; DROP TABLE items', ' app '])(
    'rejects nonmatching schema identifiers: %s',
    (schema) => {
      const policy = new PostgreSQLSchemaAccessPolicy(['app']);
      expect(policy.isAllowed(schema)).toBe(false);
      expect(() => policy.assertAllowed(schema)).toThrow(
        PostgreSQLSchemaNotAllowedException,
      );
      expect(() => policy.assertAllowed(schema)).toThrow(
        'PostgreSQL schema is not allowed: ' + schema,
      );
    },
  );
  it('denies all schemas when the policy has an empty allowlist', () => {
    expect(new PostgreSQLSchemaAccessPolicy([]).isAllowed('app')).toBe(false);
  });
  it('copies the input list and supports duplicate entries', () => {
    const schemas = ['app', 'APP'];
    const policy = new PostgreSQLSchemaAccessPolicy(schemas);
    schemas.push('private');
    expect(policy.isAllowed('app')).toBe(true);
    expect(policy.isAllowed('private')).toBe(false);
  });
  it('identifies the domain exception without exposing credentials', () => {
    const error = new PostgreSQLSchemaNotAllowedException('private');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('PostgreSQLSchemaNotAllowedException');
    expect(error.message).toBe('PostgreSQL schema is not allowed: private');
  });
});
