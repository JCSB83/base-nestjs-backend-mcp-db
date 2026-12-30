import { MysqlSchemaAccessPolicy } from './mysql-schema-access.policy';

describe('MysqlSchemaAccessPolicy', () => {
  it('trims configured and requested names while preserving case', () => {
    const policy = new MysqlSchemaAccessPolicy([' app ', 'app']);
    expect(policy.isAllowed(' app ')).toBe(true);
    expect(policy.isAllowed('APP')).toBe(false);
    expect(() => policy.assertAllowed('app')).not.toThrow();
    expect(() => policy.assertAllowed('private')).toThrow(
      'MySQL schema not allowed: private',
    );
  });
  it('denies all names for an empty allowlist', () => {
    const policy = new MysqlSchemaAccessPolicy([]);
    expect(policy.isAllowed('')).toBe(false);
    expect(() => policy.assertAllowed('app')).toThrow();
  });
  it('does not retain the caller array', () => {
    const schemas = ['app'];
    const policy = new MysqlSchemaAccessPolicy(schemas);
    schemas.push('private');
    expect(policy.isAllowed('private')).toBe(false);
  });
});
