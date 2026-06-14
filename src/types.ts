/**
 * Types and interfaces for DataHealth Inspector
 */

export interface ColumnMetric {
  name: string;
  type: "numeric" | "categorical" | "datetime" | "text" | "unknown";
  missingCount: number;
  missingPercentage: number;
  uniquesCount: number;
  entropyLevel: "High variety" | "Medium variety" | "Low variety" | "Constant";
  entropyDescription: string;
  isCustomId: boolean;
  // Numeric metrics
  mean?: number;
  median?: number;
  min?: number;
  max?: number;
  stdDev?: number;
  skewness?: "Right-skewed" | "Left-skewed" | "Mostly normal" | "N/A";
  outliersCount?: number;
  outliersPercentage?: number;
  outlierIndices?: number[];
  // Categorical details for charts
  valueCounts?: { value: string; count: number }[];
}

export interface DuplicateSummary {
  totalRows: number;
  duplicateCount: number;
  duplicatePercentage: number;
  duplicateGroups: { [key: string]: number[] }; // Key hash -> Row indices
  selectedKeys: string[]; // List of columns checked for duplicates
}

export interface Dataset {
  name: string;
  size: number; // in bytes
  rowCount: number;
  colCount: number;
  columns: ColumnMetric[];
  records: any[]; // all parsed rows as object keyed by column names
  duplicateInfo: DuplicateSummary;
  healthScore: number;
  issues: {
    critical: string[];
    warnings: string[];
    infos: string[];
  };
}

export interface PlayGroundPrompt {
  systemPrompt: string;
  userTemplate: string;
  temperature: number;
}
