export interface OracleQueryResult {
    rowCount: number;
    rows: Record<string, unknown>[];
}