import { ColumnMetric, DuplicateSummary, Dataset } from "./types";

/**
 * Robust CSV parser that handles quotes and commas inside cells.
 */
export function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let inQuotes = false;
  let currentField = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentField += '"';
        i++; // Skip second quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(currentField);
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++; // Skip \n after \r
      }
      row.push(currentField);
      if (row.length > 0 && !(row.length === 1 && row[0] === "")) {
        lines.push(row);
      }
      row = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField || row.length > 0) {
    row.push(currentField);
    if (row.length > 0 && !(row.length === 1 && row[0] === "")) {
      lines.push(row);
    }
  }

  if (lines.length === 0) return { headers: [], rows: [] };

  const headers = lines[0].map(h => (h || "").trim());
  const dataRows = lines.slice(1).filter(r => r.length > 0 && r.some(val => val.trim() !== ""));

  // Pad or trim data rows to match headers length
  const standardizedRows = dataRows.map(r => {
    if (r.length < headers.length) {
      return [...r, ...Array(headers.length - r.length).fill("")];
    }
    return r.slice(0, headers.length).map(v => v.trim());
  });

  return { headers, rows: standardizedRows };
}

/**
 * Core mathematical engine that inspects a dataset client-side
 */
export function analyzeDataset(
  fileName: string,
  fileSize: number,
  headers: string[],
  rows: string[][],
  customDuplicateKeys?: string[]
): Dataset {
  const rowCount = rows.length;
  const colCount = headers.length;

  // 1. Convert rows to object records for easier property lookup
  const records = rows.map((row) => {
    const record: any = {};
    headers.forEach((h, idx) => {
      record[h] = row[idx];
    });
    return record;
  });

  // 2. Identify Selected Duplicate Keys (Default to ALL columns if none specified)
  const duplicateKeys = customDuplicateKeys && customDuplicateKeys.length > 0
    ? customDuplicateKeys
    : headers;

  // 3. Compute Duplicates
  const duplicateGroups: { [key: string]: number[] } = {};
  rows.forEach((row, rowIndex) => {
    // Generate a hash representing the selected composite columns
    const hashValues = duplicateKeys.map(k => {
      const colIdx = headers.indexOf(k);
      return colIdx >= 0 ? row[colIdx] : "";
    });
    const hash = JSON.stringify(hashValues);
    if (!duplicateGroups[hash]) {
      duplicateGroups[hash] = [];
    }
    duplicateGroups[hash].push(rowIndex);
  });

  let duplicateCount = 0;
  Object.values(duplicateGroups).forEach((indices) => {
    if (indices.length > 1) {
      duplicateCount += (indices.length - 1);
    }
  });

  const duplicatePercentage = rowCount > 0 ? (duplicateCount / rowCount) * 100 : 0;
  const duplicateInfo: DuplicateSummary = {
    totalRows: rowCount,
    duplicateCount,
    duplicatePercentage,
    duplicateGroups,
    selectedKeys: duplicateKeys
  };

  // 4. Audit each Column
  const columns: ColumnMetric[] = headers.map((colName, colIdx) => {
    const rawValues = rows.map(r => r[colIdx]);

    // Missing checks
    const missingCount = rawValues.filter(
      v => v === undefined || v === null || v.trim() === "" || v.toLowerCase() === "null" || v.toLowerCase() === "na" || v.toLowerCase() === "n/a"
    ).length;
    const missingPercentage = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;

    // Separate clean values
    const cleanValues = rawValues.filter(
      v => v !== undefined && v !== null && v.trim() !== "" && v.toLowerCase() !== "null" && v.toLowerCase() !== "na" && v.toLowerCase() !== "n/a"
    );

    // Auto-detect type
    let type: "numeric" | "categorical" | "datetime" | "text" | "unknown" = "unknown";
    if (cleanValues.length === 0) {
      type = "unknown";
    } else {
      // Test numeric
      const numericCount = cleanValues.filter(v => !isNaN(Number(v))).length;
      const isNumericRatio = numericCount / cleanValues.length > 0.85;

      if (isNumericRatio) {
        type = "numeric";
      } else {
        // Test datetime
        const dateCount = cleanValues.filter(v => {
          const timestamp = Date.parse(v);
          return !isNaN(timestamp) && v.match(/\d+/) && v.length > 4;
        }).length;
        const isDateRatio = dateCount / cleanValues.length > 0.8;

        if (isDateRatio) {
          type = "datetime";
        } else {
          // Check cardinality to split text vs categorical
          const uniqueSet = new Set(cleanValues);
          if (uniqueSet.size < Math.max(10, rowCount * 0.4)) {
            type = "categorical";
          } else {
            type = "text";
          }
        }
      }
    }

    // Uniques & Cardinality
    const uniques = Array.from(new Set(cleanValues));
    const uniquesCount = uniques.length;

    // Detect if constant or possible ID
    const isCustomId = (type === "numeric" || type === "text") && uniquesCount === cleanValues.length && cleanValues.length > 3;

    // Measure Entropy Level (informational proxy)
    let entropyLevel: "High variety" | "Medium variety" | "Low variety" | "Constant" = "High variety";
    let entropyDescription = "";

    if (uniquesCount <= 1) {
      entropyLevel = "Constant";
      entropyDescription = "This column has exactly 0-1 unique value, providing no informational entropy.";
    } else {
      const ratio = uniquesCount / (rowCount || 1);
      if (ratio > 0.7) {
        entropyLevel = "High variety";
        entropyDescription = "Very high cardinality. This column behaves like a unique key, primary key, or free text field.";
      } else if (ratio < 0.1) {
        entropyLevel = "Low variety";
        entropyDescription = "Low uniqueness. This behaves like a structured category or tag label with repetitive groups.";
      } else {
        entropyLevel = "Medium variety";
        entropyDescription = "Balanced distribution of unique distinct text labels.";
      }
    }

    // Calculate value counts for categorical (max top 10 for charts)
    let valueCounts: { value: string; count: number }[] = [];
    if (type === "categorical" || type === "text" || type === "unknown") {
      const counts: { [key: string]: number } = {};
      cleanValues.forEach(v => {
        counts[v] = (counts[v] || 0) + 1;
      });
      valueCounts = Object.entries(counts)
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    }

    // Build metric response
    const metric: ColumnMetric = {
      name: colName,
      type,
      missingCount,
      missingPercentage,
      uniquesCount,
      entropyLevel,
      entropyDescription,
      isCustomId,
      valueCounts: valueCounts.length > 0 ? valueCounts : undefined,
    };

    // Calculate Stats for numerical columns
    if (type === "numeric" && cleanValues.length > 0) {
      const nums = cleanValues.map(v => Number(v)).sort((a, b) => a - b);
      const total = nums.reduce((sum, v) => sum + v, 0);
      const mean = total / nums.length;

      // Median
      const mid = Math.floor(nums.length / 2);
      const median = nums.length % 2 !== 0 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;

      // Min/Max
      const min = nums[0];
      const max = nums[nums.length - 1];

      // Std Dev (Welford's multi-pass for speed & simplicity)
      const variances = nums.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0);
      const stdDev = nums.length > 1 ? Math.sqrt(variances / (nums.length - 1)) : 0;

      // Skewness
      let skewness: "Right-skewed" | "Left-skewed" | "Mostly normal" | "N/A" = "Mostly normal";
      if (stdDev > 0) {
        // Pearson median skewness coefficient: 3 * (Mean - Median) / stdDev
        const skewCoeff = 3 * (mean - median) / stdDev;
        if (skewCoeff > 0.8) {
          skewness = "Right-skewed";
        } else if (skewCoeff < -0.8) {
          skewness = "Left-skewed";
        } else {
          skewness = "Mostly normal";
        }
      } else {
        skewness = "N/A";
      }

      // Outlier identification using IQR (Tukey's Fences)
      const q1Idx = Math.floor(nums.length * 0.25);
      const q3Idx = Math.floor(nums.length * 0.75);
      const q1 = nums[q1Idx];
      const q3 = nums[q3Idx];
      const iqr = q3 - q1;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;

      // Find indices of outliers in the main data set
      const outlierIndices: number[] = [];
      let outliersCount = 0;
      rawValues.forEach((val, rIdx) => {
        const numVal = Number(val);
        if (val !== "" && !isNaN(numVal)) {
          if (numVal < lowerFence || numVal > upperFence) {
            outlying: {
              outlierIndices.push(rIdx);
              outliersCount++;
            }
          }
        }
      });

      const outliersPercentage = rowCount > 0 ? (outliersCount / rowCount) * 100 : 0;

      metric.mean = Number(mean.toFixed(2));
      metric.median = Number(median.toFixed(2));
      metric.min = Number(min.toFixed(2));
      metric.max = Number(max.toFixed(2));
      metric.stdDev = Number(stdDev.toFixed(2));
      metric.skewness = skewness;
      metric.outliersCount = outliersCount;
      metric.outliersPercentage = Number(outliersPercentage.toFixed(1));
      metric.outlierIndices = outlierIndices;
    }

    return metric;
  });

  // 5. Generate Issues List
  const critical: string[] = [];
  const warnings: string[] = [];
  const infos: string[] = [];

  // Issue processing
  columns.forEach(col => {
    // Missing values warnings
    if (col.missingPercentage > 40) {
      critical.push(`High Data Void: Column **${col.name}** has ${col.missingPercentage.toFixed(1)}% missing values. It should likely be imputed or entirely dropped before modeling.`);
    } else if (col.missingPercentage > 10) {
      warnings.push(`Incomplete Feature: Column **${col.name}** is missing ${col.missingPercentage.toFixed(1)}% of its values.`);
    }

    // Outlier warning
    if (col.outliersPercentage && col.outliersPercentage > 8) {
      warnings.push(`Heavy Outliers: Column **${col.name}** contains ${col.outliersPercentage}% potential outliers (IQR method), which can bias models.`);
    }

    // High skewness warning
    if (col.skewness && col.skewness !== "Mostly normal" && col.skewness !== "N/A") {
      infos.push(`Highly Skewed: Column **${col.name}** is **${col.skewness}**. Gradient boosts or transformations (Log/Box-Cox) recommended.`);
    }

    // Cardinality Warnings
    if (col.entropyLevel === "Constant") {
      critical.push(`Zero entropy feature: Column **${col.name}** has constant value. This introduces zero variance and should be removed.`);
    } else if (col.entropyLevel === "High variety" && col.type === "text" && !col.isCustomId) {
      infos.push(`High Variety Label: Column **${col.name}** has high text entropy, behaving like descriptive notes or comment variables.`);
    }
  });

  // Duplicate checks
  if (duplicatePercentage > 15) {
    critical.push(`Sourcing Redundancy: High percentage of duplicate key records detected: **${duplicatePercentage.toFixed(1)}%** duplicates. Cleanse duplicates to prevent overfitting.`);
  } else if (duplicateCount > 0) {
    warnings.push(`Repeated Profiles: Dataset has **${duplicateCount}** duplicate records (${duplicatePercentage.toFixed(1)}% of pool).`);
  } else {
    infos.push(`Clean Uniqueness: 100% of row entries are unique under the selected hash keys.`);
  }

  // 6. Formulate Overall Health Score
  let score = 100;

  // Deduct missing columns
  columns.forEach(col => {
    if (col.missingPercentage > 40) {
      score -= 15;
    } else if (col.missingPercentage > 10) {
      score -= 5;
    } else if (col.missingPercentage > 0) {
      score -= 1;
    }

    if (col.entropyLevel === "Constant") {
      score -= 8;
    }
    if (col.outliersPercentage && col.outliersPercentage > 10) {
      score -= 4;
    }
  });

  // Deduct duplicates
  if (duplicatePercentage > 15) {
    score -= 20;
  } else if (duplicatePercentage > 5) {
    score -= 10;
  } else if (duplicatePercentage > 0) {
    score -= 3;
  }

  // Clamp health score 0 - 100
  score = Math.max(5, Math.min(100, Math.floor(score)));

  return {
    name: fileName,
    size: fileSize,
    rowCount,
    colCount,
    columns,
    records,
    duplicateInfo,
    healthScore: score,
    issues: {
      critical,
      warnings,
      infos
    }
  };
}
