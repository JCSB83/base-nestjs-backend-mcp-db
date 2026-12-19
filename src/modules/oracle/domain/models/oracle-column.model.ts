export interface OracleColumn {
    name: string;
    dataType: string;
    dataLength: number;
    precision: number | null;
    scale: number | null;
    nullable: boolean;
}