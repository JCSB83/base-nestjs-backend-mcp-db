import { Injectable } from '@nestjs/common';
import { Parser } from 'node-sql-parser';
import { MysqlSqlValidatorPort } from '../../application/ports/mysql-sql-validator.port';

@Injectable()
export class MysqlSqlValidatorAdapter implements MysqlSqlValidatorPort {
    private readonly parser = new Parser(); 
    private readonly maxSqlLength = 16_384;

     private readonly forbiddenStatementTypes = new Set([
        'insert',
        'update',
        'delete',
        'replace',
        'truncate',
        'create',
        'drop',
        'alter',
        'rename',
        'set',
        'call',
        'execute',
        'grant',
        'revoke',
        'use',
        'lock',
        'unlock',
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
        'ceiling',
        'floor',
        'lower',
        'upper',
        'length',
        'char_length',
        'trim',
        'ltrim',
        'rtrim',
        'concat',
        'concat_ws',
        'substring',
        'replace',
        'coalesce',
        'nullif',
        'ifnull',
        'date',
        'date_format',
        'date_add',
        'date_sub',
        'datediff',
        'year',
        'month',
        'day',
        'now',
        'curdate',
        'curtime',
        'current_date',
        'current_time',
        'current_timestamp',
    ]);

    validate(sql: string, engine: 'mysql' | 'mariadb' = 'mysql'): void {
        if (!sql.trim()) {
            throw new Error('SQL query cannot be empty');
        }

        if (sql.length > this.maxSqlLength) {
            throw new Error('SQL query exceeds maximum length');
        }

        if (/\/\*|--|#/.test(sql)) {
            throw new Error('SQL comments are not allowed');
        }

        let ast: ReturnType<Parser['astify']>;

        try {
            ast = this.parser.astify(sql, {
                database: engine === 'mariadb'
                    ? 'MariaDB'
                    : 'MySQL',
            });
        } catch {
            throw new Error('Invalid or unsupported SQL syntax');
        }

        const statements = Array.isArray(ast) ? ast : [ast];

        if (statements.length !== 1) {
            throw new Error('Only one SQL statement is allowed');
        }

        const statement = statements[0];

        if (statement.type !== 'select') {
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
            this.forbiddenStatementTypes.has(ast.type)
        ) {
            throw new Error('Write operations are not allowed');
        }

        if (ast.type === 'select') {
            this.validateSelect(ast);
        }

        if (
            ast.type === 'function' ||
            ast.type === 'aggr_func' ||
            ast.type === 'window_func'
        ) {
            this.validateFunction(ast.name);
        }

        if (
            ast.type === 'var' ||
            ast.type === 'variable' ||
            ast.type === 'var_string' ||
            ast.operator === ':='
        ) {
            throw new Error('SQL variables are not allowed');
        }

        for (const value of Object.values(ast)) {
            this.inspectNode(value);
        }
    }

    private validateSelect(ast: Record<string, unknown>): void {
        if (ast.locking_read || ast.for || ast.lock) {
            throw new Error('Locking queries are not allowed');
        }

        if (ast.into !== null && ast.into !== undefined) {
            const into = ast.into;

            if (
                typeof into !== 'object' ||
                Object.entries(into).some(
                    ([key, value]) =>
                        key !== 'loc' &&
                        value !== null &&
                        value !== undefined,
                )
            ) {
                throw new Error('SELECT INTO is not allowed');
            }
        }
    }

     private validateFunction(value: unknown): void {
        const name = this.extractFunctionName(value);

        if (!name || !this.allowedFunctions.has(name.toLowerCase())) {
            throw new Error(
                `SQL function is not allowed: ${name ?? 'unknown'}`,
            );
        }
    }

    private extractFunctionName(value: unknown): string | undefined {
        if (typeof value === 'string') {
            return value;
        }

        if (!value || typeof value !== 'object') {
            return undefined;
        }

        const fn = value as Record<string, unknown>;

        if (fn.schema || fn.db) {
            throw new Error('Qualified SQL functions are not allowed');
        }

        if (!Array.isArray(fn.name) || fn.name.length !== 1) {
            return undefined;
        }

        const name = fn.name[0] as Record<string, unknown> | null;

        return typeof name?.value === 'string'
            ? name.value
            : undefined;
    }
}