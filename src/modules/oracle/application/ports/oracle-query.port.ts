import { OracleQueryParameter } from "../../domain/models/oracle-query-parameter.model";
import { OracleQueryResult } from "../../domain/models/oracle-query-result.model";

export abstract class OracleQueryPort {
    abstract execute(connectionId: string, sql: string, parameters?: OracleQueryParameter[]): Promise<OracleQueryResult>;
}