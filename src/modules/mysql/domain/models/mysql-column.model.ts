export interface MysqlColumn {
    name: string;
    position: number;
    dataType: string;
    columnType: string;
    maxLength: number | null;
    precision: number | null;
    scale: number | null;
    nullable: boolean;
    defaultValue: string | null;
    isAutoIncrement: boolean;
    isGenerated: boolean;
    columnKey: string;
    comment: string;
}