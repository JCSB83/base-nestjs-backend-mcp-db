export interface PostgreSQLColumn {
    name: string;
    position: number;
    dataType: string;
    udtName: string;
    maxLength: number | null;
    precision: number | null;
    scale: number | null;
    nullable: boolean;
    defaultValue: string | null;
    isIdentity: boolean;
    isGenerated: boolean;
}