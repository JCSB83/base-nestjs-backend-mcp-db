import { Injectable } from '@nestjs/common';
import { parse } from 'pgsql-ast-parser';
import { PostgresqlSqlValidatorPort } from '../../application/ports/postgresql-sql-validator.port';

@Injectable()
export class PostgresqlSqlValidatorAdapter implements PostgresqlSqlValidatorPort {
    private readonly maxSqlLength = 16_384;

    private readonly allowedStatementTypes = new Set([
        'select',
        'union',
        'union all',
        'with',
    ]);

    private readonly allowedFunctions = new Set([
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
    ]);

    validate(sql: string): void {
        if (!sql.trim()) {
            throw new Error('SQL query cannot be empty');
        }

        if (sql.length > this.maxSqlLength) {
            throw new Error('SQL query exceeds maximum length');
        }

        let statements: ReturnType<typeof parse>;

        try {
            statements = parse(sql);
        } catch {
            throw new Error('Invalid or unsupported SQL syntax');
        }

        if (statements.length !== 1) {
            throw new Error('Only one SQL statement is allowed');
        }

        const statement = statements[0];

        if (!this.allowedStatementTypes.has(statement.type)) {
            throw new Error('Only read-only queries are allowed');
        }

        this.inspectNode(statement);
    }

    private inspectNode(node: unknown): void {
        if (node === null || typeof node !== 'object') {
            return;
        }

        if (Array.isArray(node)) {
            for (const item of node) {
                this.inspectNode(item);
            }

            return;
        }

        const ast = node as Record<string, unknown>;

        if (
            typeof ast.type === 'string' &&
            [
                'insert',
                'update',
                'delete',
                'truncate table',
                'create table',
                'drop table',
                'alter table',
            ].includes(ast.type)
        ) {
            throw new Error('Write operations are not allowed');
        }

        if (ast.type === 'select' && (ast.for || ast.into)) {
            throw new Error('Locking and SELECT INTO are not allowed');
        }

        if (ast.type === 'call') {
            this.validateFunction(ast.function);
        }

        for (const value of Object.values(ast)) {
            this.inspectNode(value);
        }
    }

    private validateFunction(value: unknown): void {
        if (!value || typeof value !== 'object') {
            throw new Error('Invalid SQL function');
        }

        const fn = value as Record<string, unknown>;

        if (
            typeof fn.name !== 'string' ||
            (fn.schema && fn.schema !== 'pg_catalog') ||
            !this.allowedFunctions.has(fn.name)
        ) {
            throw new Error('SQL function is not allowed');
        }
    }
}