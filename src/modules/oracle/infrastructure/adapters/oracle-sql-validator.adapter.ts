import { Injectable } from '@nestjs/common';
import { OracleSqlValidatorPort } from '../../application/ports/oracle-sql-validator.port';

@Injectable()
export class OracleSqlValidatorAdapter implements OracleSqlValidatorPort
{
    private readonly maxSqlLength = 16_384;
    private readonly forbiddenKeywords = new Set([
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
    ]);

    validate(sql: string): void {
        if (!sql.trim()) {
            throw new Error('SQL query cannot be empty');
        }

        if (sql.length > this.maxSqlLength) {
            throw new Error('SQL query exceeds maximum length');
        }

        const normalized = this.normalize(sql);

        if (!/^(SELECT|WITH)\b/.test(normalized)) {
            throw new Error('Only read-only queries are allowed');
        }

        if (normalized.includes(';')) {
            throw new Error('Multiple SQL statements are not allowed');
        }

        if (normalized.includes('@')) {
            throw new Error('Database links are not allowed');
        }

        const tokens = normalized.match(/[A-Z_][A-Z0-9_$#]*/g) ?? [];

        for (const token of tokens) {
            if (this.forbiddenKeywords.has(token)) {
                throw new Error(
                    `SQL keyword is not allowed: ${token}`,
                );
            }
        }

        if (/\bFOR\s+UPDATE\b/.test(normalized)) {
            throw new Error('Row locking is not allowed');
        }

        if (/\b(?:DBMS_|UTL_)[A-Z0-9_$#]*/.test(normalized)) {
            throw new Error('Oracle system packages are not allowed');
        }
    }

    private normalize(sql: string): string {
        let result = '';
        let index = 0;

        while (index < sql.length) {
            const current = sql[index];
            const next = sql[index + 1];

            // Reject alternative Oracle quoting syntax.
            if (
                (current === 'q' || current === 'Q') &&
                next === "'"
            ) {
                throw new Error(
                    'Alternative quoting syntax is not supported',
                );
            }

            // Reject comments, including optimizer hints.
            if (
                (current === '-' && next === '-') ||
                (current === '/' && next === '*')
            ) {
                throw new Error('SQL comments are not allowed');
            }

            // Reject quoted identifiers in this initial policy.
            if (current === '"') {
                throw new Error(
                    'Quoted identifiers are not supported',
                );
            }

            // Ignore string literals.
            if (current === "'") {
                index++;
                let closed = false;

                while (index < sql.length) {
                    if (sql[index] === "'") {
                        if (sql[index + 1] === "'") {
                            index += 2;
                            continue;
                        }

                        index++;
                        closed = true;
                        break;
                    }

                    index++;
                }

                if (!closed) {
                    throw new Error('Unterminated SQL string');
                }

                result += ' ';
                continue;
            }

            result += current;
            index++;
        }

        return result.trim().toUpperCase();
    }
}