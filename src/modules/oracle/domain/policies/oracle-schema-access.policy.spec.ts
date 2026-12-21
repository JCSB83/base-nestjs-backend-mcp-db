import { OracleSchemaAccessPolicy } from './oracle-schema-access.policy';
import { OracleSchemaNotAllowedException } from '../exceptions/oracle-schema-not-allowed.exception';

describe('OracleSchemaAccessPolicy', () => {
  it.each(['app', 'APP', 'aPp'])(
    'allows configured schemas regardless of case: %s',
    (schema) => {
      const policy = new OracleSchemaAccessPolicy(['App']);
      expect(policy.isAllowed(schema)).toBe(true);
      expect(() => policy.assertAllowed(schema)).not.toThrow();
    },
  );
  it.each(['', 'other', 'app.extra', 'app; DROP TABLE items', ' app '])(
    'rejects nonmatching schema identifiers: %s',
    (schema) => {
      const policy = new OracleSchemaAccessPolicy(['app']);
      expect(policy.isAllowed(schema)).toBe(false);
      expect(() => policy.assertAllowed(schema)).toThrow(
        OracleSchemaNotAllowedException,
      );
      expect(() => policy.assertAllowed(schema)).toThrow(
        'Oracle schema is not allowed: ' + schema,
      );
    },
  );
  it('denies all schemas when the policy has an empty allowlist', () => {
    expect(new OracleSchemaAccessPolicy([]).isAllowed('app')).toBe(false);
  });
  it('copies the input list and supports duplicate entries', () => {
    const schemas = ['app', 'APP'];
    const policy = new OracleSchemaAccessPolicy(schemas);
    schemas.push('private');
    expect(policy.isAllowed('app')).toBe(true);
    expect(policy.isAllowed('private')).toBe(false);
  });
  it('identifies the domain exception without exposing credentials', () => {
    const error = new OracleSchemaNotAllowedException('private');
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('OracleSchemaNotAllowedException');
    expect(error.message).toBe('Oracle schema is not allowed: private');
  });
});
