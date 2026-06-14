import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Info,
  Sliders,
  Settings2,
  Copy,
  Download,
  Search,
  RefreshCw,
  TrendingUp,
  BarChart,
  Activity,
  User,
  Users,
  Grid,
  ChevronRight,
  Eye,
  Trash2,
  Sparkles,
  Layers,
  HelpCircle,
  Clock,
  ArrowRight,
  Menu,
  X
} from "lucide-react";
import { analyzeDataset, parseCSV } from "./dataAnalyzer";
import { SAMPLE_DATASETS } from "./sampleData";
import { Dataset, ColumnMetric } from "./types";
import AIPromptPlayground from "./components/AIPromptPlayground";

export default function App() {
  // Navigation & Screen selection
  const [currentDataset, setCurrentDataset] = useState<Dataset | null>(null);
  const [activeTab, setActiveTab] = useState<string>("overview");
  const [isProcessingCSV, setIsProcessingCSV] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  // Settings state values
  const [missingThreshold, setMissingThreshold] = useState<number>(20); // above this warning!
  const [tempDuplicateKeys, setTempDuplicateKeys] = useState<string[]>([]);
  const [selectedColumnForDist, setSelectedColumnForDist] = useState<string>("");
  const [copiedText, setCopiedText] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Clear toast automatically after 4 seconds
  useEffect(() => {
    if (successToast) {
      const timer = setTimeout(() => setSuccessToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [successToast]);

  const handleDeduplicate = (method: "keep-first" | "keep-last" | "drop-all") => {
    if (!currentDataset) return;
    
    const headers = currentDataset.columns.map(col => col.name);
    const groups = Object.values(currentDataset.duplicateInfo.duplicateGroups) as number[][];
    
    // Create a Set of row indices to remove
    const indicesToRemove = new Set<number>();
    
    groups.forEach((indices) => {
      if (indices.length > 1) {
        if (method === "keep-first") {
          indices.slice(1).forEach(idx => indicesToRemove.add(idx));
        } else if (method === "keep-last") {
          indices.slice(0, -1).forEach(idx => indicesToRemove.add(idx));
        } else if (method === "drop-all") {
          indices.forEach(idx => indicesToRemove.add(idx));
        }
      }
    });
    
    if (indicesToRemove.size === 0) {
      setSuccessToast("No duplicate rows found to clean under active composite keys.");
      return;
    }
    
    const originalRows = currentDataset.records.map(r => headers.map(h => r[h]));
    const filteredRows = originalRows.filter((_, idx) => !indicesToRemove.has(idx));
    
    const reAnalyzed = analyzeDataset(
      currentDataset.name,
      currentDataset.size,
      headers,
      filteredRows,
      tempDuplicateKeys
    );
    
    setCurrentDataset(reAnalyzed);
    setSuccessToast(`Deduplication success (${method === "keep-first" ? "kept original" : method === "keep-last" ? "kept last" : "dropped all copies"}). Excluded ${indicesToRemove.size} redundant rows.`);
  };

  const handleExcludeRow = (rowIndex: number, contextLabel: string) => {
    if (!currentDataset) return;
    const headers = currentDataset.columns.map(col => col.name);
    const originalRows = currentDataset.records.map(r => headers.map(h => r[h]));
    const filteredRows = originalRows.filter((_, idx) => idx !== rowIndex);
    
    const reAnalyzed = analyzeDataset(
      currentDataset.name,
      currentDataset.size,
      headers,
      filteredRows,
      tempDuplicateKeys
    );
    
    setCurrentDataset(reAnalyzed);
    setSuccessToast(`Dropped anomalous Row ${rowIndex + 1} (${contextLabel}). Re-evaluating statistical scales.`);
  };

  // Drag and drop styles
  const [dragOver, setDragOver] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Seed sample dataset on demand
  const handleLoadSample = (sampleId: string) => {
    setIsProcessingCSV(true);
    setErrorText(null);
    try {
      const sample = SAMPLE_DATASETS.find(s => s.id === sampleId);
      if (!sample) throw new Error("Sample dataset not found.");

      const { headers, rows } = parseCSV(sample.csvContent);
      if (headers.length === 0 || rows.length === 0) {
        throw new Error("Unable to parse CSV sample schema.");
      }

      // Analyze dataset and feed context
      const analyzed = analyzeDataset(sample.name, sample.csvContent.length, headers, rows);
      setCurrentDataset(analyzed);
      setTempDuplicateKeys(analyzed.columns.map(c => c.name));

      // Auto-focus first column for distribution view
      if (analyzed.columns.length > 0) {
        setSelectedColumnForDist(analyzed.columns[0].name);
      }

      setActiveTab("overview");
    } catch (err: any) {
      console.error(err);
      setErrorText(err.message || "An error occurred while loading the sample.");
    } finally {
      setIsProcessingCSV(false);
    }
  };

  // Human bytes display
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  // Re-run duplicates checks when list of keys changes
  const handleToggleDuplicateKey = (colName: string) => {
    if (!currentDataset) return;
    let newKeys = [...tempDuplicateKeys];
    if (newKeys.includes(colName)) {
      // Don't let it empty
      if (newKeys.length > 1) {
        newKeys = newKeys.filter(k => k !== colName);
      }
    } else {
      newKeys.push(colName);
    }
    setTempDuplicateKeys(newKeys);

    // Re-eval metrics over selected keys
    const reAnalyzed = analyzeDataset(
      currentDataset.name,
      currentDataset.size,
      currentDataset.columns.map(c => c.name),
      currentDataset.records.map(r => currentDataset.columns.map(c => r[c.name])),
      newKeys
    );
    setCurrentDataset(reAnalyzed);
  };

  // Drop / File upload loader
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    loadLocalFile(files[0]);
  };

  const loadLocalFile = (file: File) => {
    if (!file.name.endsWith(".csv")) {
      setErrorText("Only authentic comma-separated value (.csv) file formats are supported.");
      return;
    }

    setIsProcessingCSV(true);
    setErrorText(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text || text.trim() === "") {
          throw new Error("File appears to be empty or malformed.");
        }

        const { headers, rows } = parseCSV(text);
        if (headers.length === 0 || rows.length === 0) {
          throw new Error("Columns or row grids could not be identified automatically. Confirm standard formatting.");
        }

        const analyzed = analyzeDataset(file.name, file.size, headers, rows);
        setCurrentDataset(analyzed);
        setTempDuplicateKeys(analyzed.columns.map(c => c.name));

        if (analyzed.columns.length > 0) {
          setSelectedColumnForDist(analyzed.columns[0].name);
        }

        setActiveTab("overview");
      } catch (err: any) {
        console.error(err);
        setErrorText(err.message || "Failed to successfully parse your Custom CSV.");
      } finally {
        setIsProcessingCSV(false);
      }
    };
    reader.readAsText(file);
  };

  // Drag and drop event listeners
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const onDragLeave = () => {
    setDragOver(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      loadLocalFile(files[0]);
    }
  };

  // Helper score grading color styles
  const getHealthMeta = (score: number) => {
    if (score >= 90) return { grade: "A", color: "text-emerald-600 bg-emerald-50 border-emerald-200 fill-emerald-600", pill: "bg-emerald-500 text-white" };
    if (score >= 80) return { grade: "B", color: "text-teal-600 bg-teal-50 border-teal-200 fill-teal-600", pill: "bg-teal-500 text-white" };
    if (score >= 70) return { grade: "C", color: "text-amber-600 bg-amber-50 border-amber-200 fill-amber-600", pill: "bg-amber-400 text-primary-900" };
    if (score >= 55) return { grade: "D", color: "text-orange-600 bg-orange-50 border-orange-200 fill-orange-600", pill: "bg-orange-500 text-white" };
    return { grade: "F", color: "text-red-600 bg-red-50 border-red-200 fill-red-600", pill: "bg-red-600 text-white" };
  };

  // Dynamic recommendations computed based on critical flags
  const getDynamicRecommendations = (dataset: Dataset) => {
    const list: string[] = [];
    dataset.columns.forEach(c => {
      if (c.missingPercentage > 40) {
        list.push(`The feature **${c.name}** contains serious voids (${c.missingPercentage.toFixed(1)}% missing). Drop the column or isolate rows to prevent biased statistical encoders.`);
      } else if (c.missingPercentage > 10) {
        list.push(`Impute minor gaps in **${c.name}** using its computed median value (${c.median || "numeric proxy"}) to optimize gradient training.`);
      }
      if (c.entropyLevel === "Constant") {
        list.push(`Remove zero-variance feature **${c.name}** (constant values)—this adds no classification coefficient value.`);
      }
      if (c.isCustomId) {
        list.push(`Exclude row-unique index column **${c.name}** from models to avoid severe system memorization/overfitting.`);
      }
      if (c.outliersPercentage && c.outliersPercentage > 8) {
        list.push(`Scale outliers in **${c.name}** (${c.outliersPercentage}% anomalies) using a Robust Scaler or apply Log-transforms to normalize.`);
      }
    });

    if (dataset.duplicateInfo.duplicateCount > 0) {
      list.push(`Deduplicate overall rows down to single instances if composite duplicate keys are confirmed.`);
    }

    if (list.length === 0) {
      list.push("Excellent work! All dataset metrics verify high-dimensional coherence. Ready to export immediately.");
    }
    return list;
  };

  // Copy raw report script paste helper
  const handleCopySummaryText = () => {
    if (!currentDataset) return;
    const text = `
===== DATAHEALTH INSPECTOR AUDIT =====
Dataset: ${currentDataset.name}
Total Rows: ${currentDataset.rowCount} | Total Columns: ${currentDataset.colCount}
Integrity Score: ${currentDataset.healthScore}% (Grade: ${getHealthMeta(currentDataset.healthScore).grade})

CRITICAL ISSUES SUMMARY:
${currentDataset.issues.critical.map(i => `- ${i}`).join("\n") || "None"}

WARNINGS DETECTED:
${currentDataset.issues.warnings.map(w => `- ${w}`).join("\n") || "None"}

DATA SCHEMA OVERVIEW:
${currentDataset.columns.map(c => `* ${c.name} (${c.type}): Missing: ${c.missingCount} (${c.missingPercentage.toFixed(1)}%), Distinct: ${c.uniquesCount}`).join("\n")}
======================================
`;
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleDownloadJSONReport = () => {
    if (!currentDataset) return;
    const cleanObj = {
      inspectorVersion: "1.0.0",
      timestamp: new Date().toISOString(),
      datasetName: currentDataset.name,
      fileSizeBytes: currentDataset.size,
      recordsAudited: currentDataset.rowCount,
      dimensions: {
        cols: currentDataset.colCount,
        rows: currentDataset.rowCount
      },
      integrityScore: currentDataset.healthScore,
      diagnostics: currentDataset.columns.map(c => ({
        column: c.name,
        type: c.type,
        completenessRate: (100 - c.missingPercentage).toFixed(2) + "%",
        entropyCategory: c.entropyLevel,
        distinctLabels: c.uniquesCount,
        ...(c.type === "numeric" ? { mean: c.mean, median: c.median, outliers: c.outliersCount } : {})
      })),
      auditFlags: currentDataset.issues
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(cleanObj, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `${currentDataset.name.replace(".csv", "")}_health_report.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="min-h-screen bg-[#fbf8fa] text-[#1b1b1d] font-sans antialiased flex flex-col selection:bg-secondary-container/50">
      
      {/* Absolute Top Alert for status */}
      {isProcessingCSV && (
        <div className="fixed top-0 left-0 w-full z-50 bg-[#006c49] text-white py-xs px-md flex items-center justify-center gap-xs text-xs font-mono tracking-wider">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" /> RUNNING ALGORITHMIC INSPECTION PIPELINE...
        </div>
      )}

      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-outline-variant/50">
        <div className="max-w-7xl mx-auto px-md md:px-lg h-16 flex items-center justify-between">
          <div className="flex items-center gap-sm">
            <button
              onClick={() => setCurrentDataset(null)}
              className="flex items-center gap-xs hover:opacity-85 transition-opacity text-[#091426] focus:outline-none"
            >
              <FileSpreadsheet className="w-6 h-6 text-[#006c49]" />
              <span className="font-sans font-bold text-lg tracking-tight">DataHealth Inspector</span>
            </button>
            {currentDataset && (
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-surface-container font-mono text-xs text-on-surface-variant max-w-[200px] truncate">
                {currentDataset.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-md">
            {currentDataset ? (
              <div className="flex items-center gap-xs">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="hidden md:flex items-center gap-xs text-xs font-sans font-semibold bg-[#091426] text-white px-md py-sm rounded-lg hover:bg-[#1e293b] active:scale-95 transition-all shadow-sm"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Different CSV
                </button>
                <button
                  onClick={() => {
                    setCurrentDataset(null);
                    setMobileMenuOpen(false);
                  }}
                  className="text-xs font-sans font-semibold border border-outline text-[#45474c] px-md py-sm rounded-lg hover:bg-surface-container-low transition-colors"
                >
                  Close Dataset
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-xs">
                <button
                  onClick={() => handleLoadSample("recruiting-integrity")}
                  className="hidden md:inline-block text-xs font-sans font-semibold text-[#111c2d] hover:bg-surface-container px-md py-sm rounded-lg transition-colors"
                >
                  Quick Candidate Sample
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-xs text-xs font-sans font-semibold bg-[#006c49] text-white px-md py-sm rounded-lg hover:opacity-90 active:scale-95 transition-all"
                >
                  <Upload className="w-3.5 h-3.5" /> Import Local CSV
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".csv"
        className="hidden"
      />

      {/* Main Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-md md:p-lg flex flex-col justify-start">
        
        {/* Error State Banner */}
        {errorText && (
          <div className="mb-md p-md bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start gap-sm shadow-sm animate-fade-in">
            <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-bold text-sm block">Integrity Error Blocked File</span>
              <span className="text-xs leading-relaxed">{errorText}</span>
            </div>
            <button onClick={() => setErrorText(null)} className="text-red-500 hover:text-red-800 text-xs font-mono px-1">⨉</button>
          </div>
        )}

        {/* SCREEN 1: LANDING/HOME VIEW */}
        {!currentDataset && (
          <div className="space-y-xl py-md md:py-lg animate-fade-in">
            
            {/* Hero Section */}
            <div className="text-center max-w-3xl mx-auto space-y-md">
              <div className="inline-flex items-center gap-xs px-3 py-1 rounded-full bg-[#6cf8bb]/30 text-[#005236] border border-[#6cf8bb]/50 font-mono text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Data Quality Assurance Engine
              </div>
              <h1 className="text-3xl md:text-5xl font-sans font-bold tracking-tight text-[#091426] leading-none">
                DataHealth Inspector
              </h1>
              <p className="text-base md:text-lg text-[#45474c] leading-relaxed max-w-2xl mx-auto">
                Check your CSV data quality before AI & analytics. Run comprehensive checks on missing values, completeness, duplicates, entropy, distribution, and outliers instantly.
              </p>

              {/* Upload Drop Zone Box */}
              <div
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`p-lg md:p-xl rounded-2xl border-2 border-dashed cursor-pointer transition-all text-center space-y-md relative group ${
                  dragOver
                    ? "border-secondary bg-secondary-container/10 ring-2 ring-secondary/30 scale-102"
                    : "border-outline-variant hover:border-secondary hover:bg-white"
                }`}
              >
                <div className="w-14 h-14 mx-auto rounded-full bg-surface-container flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Upload className="w-6 h-6 text-[#45474c] group-hover:text-secondary" />
                </div>
                <div className="space-y-xs">
                  <h4 className="font-sans font-semibold text-[#091426] text-sm md:text-base">
                    Drag and drop your CSV dataset here
                  </h4>
                  <p className="text-xs text-on-surface-variant max-w-xs mx-auto">
                    or click to browse local files. Your files never leave your memory context. Processed entirely local-client.
                  </p>
                </div>
              </div>

              {/* Sample Datasets Prominent Selector */}
              <div className="pt-sm space-y-sm">
                <span className="text-xs font-mono uppercase tracking-wider text-on-surface-variant">
                  Don't have a file? Try an anomaly-seeded sample:
                </span>
                <div className="grid sm:grid-cols-2 gap-sm max-w-2xl mx-auto">
                  {SAMPLE_DATASETS.map((sd) => (
                    <button
                      key={sd.id}
                      onClick={() => handleLoadSample(sd.id)}
                      className="p-sm bg-white rounded-xl border border-outline-variant/60 hover:border-[#006c49] hover:shadow-sm text-left transition-all flex items-start gap-sm group active:scale-99"
                    >
                      <div className="p-2 rounded bg-surface-container text-secondary flex-shrink-0 group-hover:bg-[#6cf8bb]/10 transition-colors">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div className="space-y-[2px] truncate">
                        <span className="font-sans font-bold text-xs text-[#091426] block group-hover:text-secondary transition-colors">
                          {sd.name}
                        </span>
                        <span className="text-[11px] text-on-surface-variant leading-tight block whitespace-normal line-clamp-2">
                          {sd.description}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Explanatory Bento Grid (checks we run) */}
            <div className="border-t border-outline-variant/50 pt-xl">
              <div className="text-center space-y-xs mb-lg">
                <h3 className="font-sans font-bold text-headline-sm text-[#091426]">Algorithmic Quality Inspections</h3>
                <p className="text-xs text-on-surface-variant max-w-sm mx-auto">
                  Six foundational vector metrics mapped to detect structural leakage before modeling.
                </p>
              </div>

              <div className="grid md:grid-cols-3 gap-md">
                <div className="p-md bg-white border border-outline-variant/70 rounded-xl space-y-sm">
                  <div className="w-8 h-8 rounded-lg bg-[#d8e3fb] text-[#111c2d] flex items-center justify-center">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h4 className="font-sans font-semibold text-sm text-[#091426]">Missing Values &amp; Void Ratios</h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Quantify exact null percentages, measure holistic density arrays, and flag features failing your completeness constraints.
                  </p>
                </div>

                <div className="p-md bg-white border border-outline-variant/70 rounded-xl space-y-sm">
                  <div className="w-8 h-8 rounded-lg bg-[#6cf8bb]/20 text-[#005236] flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                  <h4 className="font-sans font-semibold text-sm text-[#091426]">Duplicate Record Hashing</h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Hash records over a customized set of prime column filters. Detect and inspect duplicate twins in real-time.
                  </p>
                </div>

                <div className="p-md bg-white border border-outline-variant/70 rounded-xl space-y-sm">
                  <div className="w-8 h-8 rounded-lg bg-yellow-50 text-amber-700 flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <h4 className="font-sans font-semibold text-sm text-[#091426]">Statistical Density Skewness</h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Check standard deviations, average boundaries, and categorize left/right asymmetrical skews that wrap ML training scales.
                  </p>
                </div>

                <div className="p-md bg-white border border-outline-variant/70 rounded-xl space-y-sm">
                  <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-700 flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                  <h4 className="font-sans font-semibold text-sm text-[#091426]">Tukey Outlier Box Filters</h4>
                  <p className="text-xs text-on-surface-variant leading-relaxed">
                    Perform Interquartile Range calculations to flag extreme entries that skew quantitative training coefficients.
                  </p>
                </div>

                <div className="p-md bg-white border border-outline-variant/70 rounded-xl space-y-sm col-span-1 md:col-span-2 flex flex-col md:flex-row justify-between items-start md:items-center gap-md">
                  <div className="space-y-sm">
                    <span className="p-1 px-2 text-[10px] font-mono bg-purple-100 text-purple-700 rounded uppercase">Specialized</span>
                    <h4 className="font-sans font-semibold text-sm text-[#091426]">Interactive Prompt Playground sandbox</h4>
                    <p className="text-xs text-on-surface-variant leading-relaxed max-w-md">
                      Customize system rules and direct Gemini prompts to generate a tailored report. Play with temperature parameters to optimize outcomes.
                    </p>
                  </div>
                  <div className="px-md py-sm rounded-lg bg-surface-container flex items-center gap-xs text-xs font-mono text-secondary-container-variant font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-secondary animate-bounce" /> Built for Prompt engineering
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* SCREEN 2: ACTIVE DIAGNOSTICS DASHBOARD */}
        {currentDataset && (
          <div className="space-y-md animate-fade-in">
            
            {/* Top Summary Header Bar */}
            <div className="bg-white p-md rounded-2xl border border-outline-variant/60 shadow-xs space-y-md">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-md">
                
                {/* Score badge & file name */}
                <div className="flex items-center gap-md">
                  <div className={`w-14 h-14 rounded-xl border flex flex-col items-center justify-center flex-shrink-0 font-sans ${getHealthMeta(currentDataset.healthScore).color}`}>
                    <span className="text-2xl font-bold font-sans tracking-tight leading-none">{getHealthMeta(currentDataset.healthScore).grade}</span>
                    <span className="text-[10px] font-mono font-semibold tracking-wide mt-1 uppercase">HEALTH</span>
                  </div>

                  <div className="space-y-xs">
                    <div className="flex flex-wrap items-center gap-sm">
                      <h2 className="font-sans font-bold text-headline-sm text-[#091426] leading-none mb-0 bg-transparent flex items-center gap-xs">
                        {currentDataset.name}
                        <span className="text-xs bg-surface-container px-2 py-0.5 rounded text-on-surface-variant font-mono font-medium">
                          {currentDataset.healthScore}/100 Score
                        </span>
                      </h2>
                    </div>
                    <p className="text-xs text-on-surface-variant font-mono">
                      Size: {formatBytes(currentDataset.size)} | Rows: <span className="font-bold text-primary">{currentDataset.rowCount}</span> | Columns: <span className="font-bold text-primary">{currentDataset.colCount}</span>
                    </p>
                  </div>
                </div>

                {/* Issues Triage Count Pills */}
                <div className="flex flex-wrap items-center gap-xs bg-surface-container-low p-1.5 rounded-xl border border-outline-variant/30 w-full lg:w-auto">
                  <div className="flex-1 lg:flex-initial text-center px-md py-xs bg-white rounded-lg border border-red-200 text-red-700 flex items-center justify-center gap-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 block flex-shrink-0" />
                    <div className="text-left font-mono">
                      <span className="text-xs font-bold block leading-none">{currentDataset.issues.critical.length}</span>
                      <span className="text-[9px] text-[#45474c] uppercase tracking-wider block mt-0.5">Criticals</span>
                    </div>
                  </div>

                  <div className="flex-1 lg:flex-initial text-center px-md py-xs bg-white rounded-lg border border-amber-200 text-amber-700 flex items-center justify-center gap-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 block flex-shrink-0" />
                    <div className="text-left font-mono">
                      <span className="text-xs font-bold block leading-none">{currentDataset.issues.warnings.length}</span>
                      <span className="text-[9px] text-[#45474c] uppercase tracking-wider block mt-0.5">Warnings</span>
                    </div>
                  </div>

                  <div className="flex-1 lg:flex-initial text-center px-md py-xs bg-white rounded-lg border border-blue-200 text-blue-700 flex items-center justify-center gap-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500 block flex-shrink-0" />
                    <div className="text-left font-mono">
                      <span className="text-xs font-bold block leading-none">{currentDataset.issues.infos.length}</span>
                      <span className="text-[9px] text-[#45474c] uppercase tracking-wider block mt-0.5">Info Logs</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Left Nav Tabs Layout */}
            <div className="space-y-md lg:space-y-0 lg:grid lg:grid-cols-12 gap-md items-start">
              
              {/* Mobile Select Tab Dropdown */}
              <div className="lg:hidden w-full bg-white p-md border border-outline-variant/50 rounded-2xl">
                <label htmlFor="tab-select" className="block text-[10px] font-mono text-outline uppercase tracking-wider font-bold mb-1">Jump to audit node:</label>
                <select
                  id="tab-select"
                  value={activeTab}
                  onChange={(e) => setActiveTab(e.target.value)}
                  className="w-full bg-slate-50 border border-outline-variant rounded-xl px-sm py-2 text-xs font-sans font-semibold text-[#091426] focus:outline-2 focus:outline-[#006c49] cursor-pointer"
                >
                  <option value="overview">📊 Overview &amp; Live Data Preview</option>
                  <option value="missing">❓ Null Values &amp; Completeness Check</option>
                  <option value="duplicates">👯 Duplicate Records &amp; Composite Keys</option>
                  <option value="entropy">🌀 Unique Cardinality &amp; Entropy levels</option>
                  <option value="distribution">📈 Distribution, Density &amp; Histograms</option>
                  <option value="outliers">🚨 Outliers candidate reviews (Tukey 1.5*IQR)</option>
                  <option value="ai-audit">✨ AI Audit Prompt Playground Sandbox</option>
                </select>
              </div>

              {/* Tabs sidebar */}
              <nav className="lg:col-span-3 bg-white p-xs rounded-2xl border border-outline-variant/60 flex flex-row overflow-x-auto lg:flex-col lg:overflow-x-visible gap-1 select-none">
                <button
                  onClick={() => setActiveTab("overview")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center gap-sm whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "overview"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <Grid className="w-4 h-4 shrink-0" /> Unified Summary Overview
                </button>

                <button
                  onClick={() => setActiveTab("missing")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center justify-between whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "missing"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <div className="flex items-center gap-sm">
                    <Layers className="w-4 h-4 shrink-0" /> Missing Values
                  </div>
                  {currentDataset.columns.some(col => col.missingPercentage > 10) && (
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </button>

                <button
                  onClick={() => setActiveTab("duplicates")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center justify-between whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "duplicates"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <div className="flex items-center gap-sm">
                    <Users className="w-4 h-4 shrink-0" /> Duplicate Keys
                  </div>
                  {currentDataset.duplicateInfo.duplicateCount > 0 && (
                    <span className="text-[10px] font-mono font-bold bg-[#eae7e9] text-primary px-1.5 py-0.5 rounded leading-none">
                      {currentDataset.duplicateInfo.duplicateCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setActiveTab("entropy")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center gap-sm whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "entropy"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <Sliders className="w-4 h-4 shrink-0" /> Cardinality &amp; Entropy
                </button>

                <button
                  onClick={() => setActiveTab("distribution")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center gap-sm whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "distribution"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <BarChart className="w-4 h-4 shrink-0" /> Distribution Spread
                </button>

                <button
                  onClick={() => setActiveTab("outliers")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-colors flex items-center justify-between whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "outliers"
                      ? "bg-[#091426] text-white"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <div className="flex items-center gap-sm">
                    <Activity className="w-4 h-4 shrink-0" /> Outlier Tukey Box
                  </div>
                  {currentDataset.columns.some(col => (col.outliersCount || 0) > 0) && (
                    <span className="w-2 h-2 rounded-full bg-orange-500" />
                  )}
                </button>

                <div className="my-1 border-t border-outline-variant/45 hidden lg:block" />

                <button
                  onClick={() => setActiveTab("ai-audit")}
                  className={`w-full text-left p-2.5 rounded-xl font-sans font-semibold text-xs transition-all flex items-center gap-sm whitespace-nowrap lg:whitespace-normal shrink-0 lg:shrink-1 ${
                    activeTab === "ai-audit"
                      ? "bg-secondary text-on-secondary"
                      : "bg-[#006c49]/10 text-secondary border border-outline-variant hover:bg-[#6cf8bb]/10"
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-emerald-600 animate-pulse fill-current" /> AI Audit Playground
                </button>
              </nav>

              {/* Main Content Area */}
              <div className="lg:col-span-9 bg-white p-md md:p-lg rounded-2xl border border-outline-variant/60 shadow-xs space-y-lg min-h-[500px]">
                
                {/* TAB: OVERVIEW */}
                {activeTab === "overview" && (
                  <div className="space-y-xl animate-fade-in">
                    
                    {/* Dimension Summary Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-sm">
                      <div className="p-sm bg-surface-container-low border border-outline-variant/40 rounded-xl space-y-xs">
                        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block">Missing values</span>
                        {(() => {
                           const totalMissingPct = currentDataset.columns.reduce((sum, c) => sum + c.missingPercentage, 0) / currentDataset.colCount;
                           let status = "Low";
                           let color = "text-emerald-700 bg-emerald-100/50 border-emerald-200";
                           if (totalMissingPct > 20) {
                             status = "High";
                             color = "text-red-700 bg-red-100/50 border-red-200";
                           } else if (totalMissingPct > 5) {
                             status = "Medium";
                             color = "text-amber-700 bg-amber-100/50 border-amber-200";
                           }
                           return (
                             <div className="space-y-[4px]">
                               <span className="font-sans font-bold text-xs block text-primary">{status}</span>
                               <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-medium ${color}`}>
                                 {totalMissingPct.toFixed(1)}% Avg Nulls
                               </span>
                             </div>
                           );
                        })()}
                      </div>

                      <div className="p-sm bg-surface-container-low border border-outline-variant/40 rounded-xl space-y-xs">
                        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block">Duplicates</span>
                        {(() => {
                           const dupPct = currentDataset.duplicateInfo.duplicatePercentage;
                           let status = "None";
                           let color = "text-emerald-700 bg-emerald-100/50 border-emerald-200";
                           if (dupPct > 15) {
                             status = "Many";
                             color = "text-red-700 bg-red-100/50 border-red-200";
                           } else if (dupPct > 0) {
                             status = "Some";
                             color = "text-amber-700 bg-amber-100/50 border-amber-200";
                           }
                           return (
                             <div className="space-y-[4px]">
                               <span className="font-sans font-bold text-xs block text-primary">{status}</span>
                               <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-medium ${color}`}>
                                 {dupPct.toFixed(1)}% ({currentDataset.duplicateInfo.duplicateCount} rows)
                               </span>
                             </div>
                           );
                        })()}
                      </div>

                      <div className="p-sm bg-surface-container-low border border-outline-variant/40 rounded-xl space-y-xs">
                        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block">Distribution</span>
                        {(() => {
                           const totalCols = currentDataset.columns.filter(c => c.type === "numeric");
                           const skewedCols = totalCols.filter(c => c.skewness && c.skewness !== "Mostly normal" && c.skewness !== "N/A");
                           
                           let status = "Mostly normal";
                           let color = "text-emerald-700 bg-emerald-100/50 border-emerald-200";
                           
                           if (skewedCols.length > 0) {
                             if (skewedCols.length / (totalCols.length || 1) > 0.5) {
                               status = "heavy-tailed";
                               color = "text-red-700 bg-red-100/50 border-red-200";
                             } else {
                               status = "skewed";
                               color = "text-amber-700 bg-amber-100/50 border-amber-200";
                             }
                           }
                           return (
                             <div className="space-y-[4px]">
                               <span className="font-sans font-bold text-xs block text-primary capitalize">{status}</span>
                               <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-medium ${color}`}>
                                 {skewedCols.length} skewed features
                               </span>
                             </div>
                           );
                        })()}
                      </div>

                      <div className="p-sm bg-surface-container-low border border-outline-variant/40 rounded-xl space-y-xs">
                        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block">Outliers</span>
                        {(() => {
                           const nuCols = currentDataset.columns.filter(c => c.type === "numeric");
                           const totalOutliers = nuCols.reduce((sum, c) => sum + (c.outliersCount ?? 0), 0);
                           const outlierRate = totalOutliers / (currentDataset.rowCount * nuCols.length || 1) * 100;
                           
                           let status = "Few";
                           let color = "text-emerald-700 bg-emerald-100/50 border-emerald-200";
                           
                           if (outlierRate > 8) {
                             status = "many";
                             color = "text-red-700 bg-red-100/50 border-red-200";
                           } else if (outlierRate > 1) {
                             status = "moderate";
                             color = "text-amber-700 bg-amber-100/50 border-amber-200";
                           }
                           return (
                             <div className="space-y-[4px]">
                               <span className="font-sans font-bold text-xs block text-primary capitalize">{status}</span>
                               <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-medium ${color}`}>
                                 {totalOutliers} spike points ({outlierRate.toFixed(1)}%)
                               </span>
                             </div>
                           );
                        })()}
                      </div>
                    </div>

                    {/* Table Preview (First 15 Rows) */}
                    <div className="space-y-sm">
                      <div className="flex justify-between items-center">
                        <div className="space-y-xs">
                          <h4 className="font-sans font-semibold text-[#091426] text-sm">Interactive Data Frame Preview</h4>
                          <p className="text-xs text-on-surface-variant">Showing active table schema of the first 12 records.</p>
                        </div>
                        <span className="text-[10px] font-mono text-on-surface-variant">Horizontal scroll enabled</span>
                      </div>

                      <div className="border border-outline-variant rounded-xl overflow-x-auto max-w-full">
                        <table className="w-full text-left text-xs text-[#1b1b1d]">
                          <thead className="bg-[#f0edef] border-b border-outline-variant text-[10px] font-mono tracking-wider uppercase text-[#45474c] select-none">
                            <tr>
                              <th className="p-sm border-r border-outline-variant/50 text-center">#</th>
                              {currentDataset.columns.map((col, idx) => (
                                <th key={idx} className="p-sm border-r border-outline-variant/50 min-w-[120px]">
                                  <div className="flex items-center justify-between">
                                    <span>{col.name}</span>
                                    <span className="text-[8px] bg-white text-secondary font-mono px-1 rounded font-normal uppercase leading-none">
                                      {col.type}
                                    </span>
                                  </div>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="bg-white font-mono gap-1">
                            {currentDataset.records.slice(0, 12).map((record, rIdx) => {
                              // Highlight duplicate rows
                              const isDuplicateRow = (Object.values(currentDataset.duplicateInfo.duplicateGroups) as number[][]).some(
                                (indices) => indices.length > 1 && indices.includes(rIdx) && indices[0] !== rIdx
                              );

                              return (
                                <tr key={rIdx} className={`border-b border-outline-variant/30 hover:bg-surface-container-low transition-colors ${isDuplicateRow ? "bg-amber-50/50" : ""}`}>
                                  <td className="p-2 border-r border-outline-variant/20 text-center text-[10px] text-on-surface-variant bg-surface-container-lowest font-bold select-none">
                                    {rIdx + 1}
                                  </td>
                                  {currentDataset.columns.map((col, cIdx) => {
                                    const val = record[col.name];
                                    const isNullVal = val === undefined || val === null || val === "";
                                    return (
                                      <td key={cIdx} className={`p-sm border-r border-outline-variant/20 truncate max-w-[150px] ${isNullVal ? "bg-red-50/30 italic text-red-500 font-bold" : ""}`}>
                                        {isNullVal ? "N/A" : val}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Recommended Next Steps */}
                    <div className="p-md bg-secondary/5 rounded-xl border border-secondary/15 space-y-sm">
                      <div className="flex items-center gap-xs text-[#006c49]">
                        <CheckCircle2 className="w-4 h-4 fill-current" />
                        <h4 className="font-sans font-bold text-sm">Algorithmic Remediation Suggestions</h4>
                      </div>
                      <ul className="space-y-xs">
                        {getDynamicRecommendations(currentDataset).map((step, idx) => (
                          <li key={idx} className="text-xs text-[#45474c] leading-relaxed flex items-start gap-sm">
                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                            {/* Format bold words inside steps */}
                            <span dangerouslySetInnerHTML={{
                              __html: step.replace(/\*\*(.*?)\*\*/g, '<strong class="text-primary">$1</strong>')
                            }} />
                          </li>
                        ))}
                      </ul>
                    </div>

                  </div>
                )}

                {/* TAB: MISSING VALUES */}
                {activeTab === "missing" && (
                  <div className="space-y-lg animate-fade-in">
                    
                    {/* Header Details */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-sm">
                      <div className="space-y-xs">
                        <h3 className="font-sans font-extrabold text-headline-sm text-primary">Cell Completeness Rates</h3>
                        <p className="text-xs text-on-surface-variant">Identify logical empty voids that disrupt dimensional encoders or tensor formats.</p>
                      </div>

                      {/* Threshold Configuration Controller */}
                      <div className="flex items-center gap-md bg-surface-container px-md py-sm rounded-xl border border-outline-variant/55 select-none shrink-0">
                        <span className="text-xs font-mono text-primary font-semibold">At-Risk Threshold:</span>
                        <div className="flex items-center gap-xs">
                          <input
                            type="range"
                            min="5"
                            max="60"
                            step="5"
                            value={missingThreshold}
                            onChange={(e) => setMissingThreshold(parseInt(e.target.value))}
                            className="w-20 accent-[#006c49]"
                          />
                          <span className="font-mono text-xs font-bold leading-none w-8 text-right bg-white p-1 rounded border">
                            {missingThreshold}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Visual Density Heat bars */}
                    <div className="space-y-md">
                      <h4 className="text-xs uppercase font-mono tracking-wider text-on-surface-variant font-bold">Column Completeness Spread (100% is Optimal)</h4>
                      
                      <div className="space-y-sm">
                        {currentDataset.columns.map((col, idx) => {
                          const completeRatio = 100 - col.missingPercentage;
                          const isFailed = col.missingPercentage >= missingThreshold;

                          return (
                            <div key={idx} className={`p-md rounded-xl border transition-all ${isFailed ? "bg-red-50/50 border-red-200" : "bg-white border-outline-variant/40"}`}>
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm mb-xs">
                                <div className="flex items-center gap-sm">
                                  <span className="font-sans font-bold text-xs text-primary">{col.name}</span>
                                  <span className="text-[9px] font-mono bg-surface-container py-0.5 px-1.5 rounded uppercase font-bold text-[#45474c]">{col.type}</span>
                                  {isFailed && (
                                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-mono text-[9px] font-extrabold flex items-center gap-xs leading-none">
                                      <AlertTriangle className="w-2.5 h-2.5 text-white fill-current" /> AT RISK
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-md font-mono text-xs">
                                  <span>Missing lines: <span className={`font-bold ${col.missingCount > 0 ? "text-red-500" : "text-[#45474c]"}`}>{col.missingCount}</span> / {currentDataset.rowCount}</span>
                                  <span className="font-bold">{completeRatio.toFixed(1)}% complete</span>
                                </div>
                              </div>

                              {/* Progress bar */}
                              <div className="h-2 w-full bg-[#eae7e9] rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${isFailed ? "bg-red-500" : completeRatio > 95 ? "bg-emerald-500" : "bg-teal-500"}`}
                                  style={{ width: `${completeRatio}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                  </div>
                )}

                {/* TAB: DUPLICATES */}
                {activeTab === "duplicates" && (
                  <div className="space-y-lg animate-fade-in">
                    
                    {/* Header Details */}
                    <div className="space-y-xs">
                      <h3 className="font-sans font-extrabold text-headline-sm text-primary">Duplicate Row Audit</h3>
                      <p className="text-xs text-on-surface-variant">Configure composite keys to mathematically identify identical records dragging down validation parameters.</p>
                    </div>

                    <div className="grid md:grid-cols-12 gap-md">
                      {/* Left: Columns checklist filters */}
                      <div className="md:col-span-5 p-md bg-surface-container-low border border-outline-variant/50 rounded-xl space-y-md select-none">
                        <div className="flex justify-between items-center pb-xs border-b border-outline-variant/30">
                          <h4 className="text-xs uppercase font-mono tracking-wider font-bold text-primary">Selected Hash Keys</h4>
                          <span className="text-[10px] font-mono text-primary font-bold">({tempDuplicateKeys.length} matching)</span>
                        </div>
                        <p className="text-[11px] text-on-surface-variant">Check columns which define uniqueness. The auditor immediately hashes composite duplicates.</p>
                        
                        <div className="space-y-sm max-h-[220px] overflow-y-auto pr-xs">
                          {currentDataset.columns.map((col, idx) => {
                            const isChecked = tempDuplicateKeys.includes(col.name);
                            return (
                              <label key={idx} className="flex items-center gap-sm p-1 hover:bg-surface-container rounded cursor-pointer text-xs">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleDuplicateKey(col.name)}
                                  className="rounded text-secondary focus:ring-secondary w-3.5 h-3.5 accent-[#006c49]"
                                />
                                <span className={`font-mono truncate ${isChecked ? "text-primary font-bold" : "text-on-surface-variant"}`}>{col.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Right: Metrics output and preview list */}
                      <div className="md:col-span-7 space-y-md">
                        <div className="p-md bg-emerald-50/50 border border-emerald-200 text-on-secondary-container rounded-xl flex items-start gap-sm">
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold font-sans text-sm block">Active duplicate report score</span>
                            <p className="text-xs text-on-surface-variant mt-xs">
                              Found **{currentDataset.duplicateInfo.duplicateCount}** matching duplicate lines (**{currentDataset.duplicateInfo.duplicatePercentage.toFixed(1)}%** of overall candidate dataset) representing identical values on chosen key hashing.
                            </p>
                          </div>
                        </div>

                        {/* Duplicates Groups previews */}
                        <div className="space-y-xs">
                          <span className="text-xs font-mono font-bold text-primary block">Example duplicate index groupings:</span>
                          <div className="bg-surface-container-lowest max-h-[160px] overflow-y-auto border border-outline-variant rounded-xl p-xs space-y-xs">
                            {(() => {
                              const duplicateKeysGroupedObj = (Object.entries(currentDataset.duplicateInfo.duplicateGroups) as [string, number[]][])
                                .filter(([key, indices]) => indices.length > 1);

                              if (duplicateKeysGroupedObj.length === 0) {
                                return <div className="text-center text-xs py-xl text-on-surface-variant">100% Unique - Clean composite profile spread.</div>;
                              }

                              return duplicateKeysGroupedObj.slice(0, 10).map(([key, indices], gIdx) => (
                                <div key={gIdx} className="p-sm bg-surface-container-low border border-outline-variant/35 rounded-lg text-xs flex justify-between items-center gap-sm">
                                  <div className="truncate flex-1">
                                    <span className="text-[10px] font-mono text-outline block leading-none mb-1">Composite Match Values</span>
                                    <code className="text-[11px] text-primary truncate block font-mono">{key.replace(/^\[|\]$/g, "")}</code>
                                  </div>
                                  <span className="font-mono text-[10px] text-red-600 bg-red-100/50 px-2 py-0.5 rounded-full font-bold">
                                    Matches Row: {indices.map(i => i + 1).join(", ")}
                                  </span>
                                </div>
                              ));
                            })()}
                          </div>
                        </div>

                        {/* Action Design (Mock Keeps / Drops) */}
                        <div id="duplicate-actions" className="space-y-2 border-t border-outline-variant/40 pt-md select-none">
                          <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider font-bold">Interactive Deduplication controls</span>
                          <div className="grid grid-cols-3 gap-xs">
                            <button
                              id="btn-keep-first"
                              onClick={() => handleDeduplicate("keep-first")}
                              className="py-2 inline-block text-center border rounded border-[#006c49] text-secondary font-mono text-[10px] uppercase font-bold hover:bg-[#6cf8bb]/10 active:opacity-75 cursor-pointer transition-colors"
                            >
                              Keep First
                            </button>
                            <button
                              id="btn-keep-last"
                              onClick={() => handleDeduplicate("keep-last")}
                              className="py-2 inline-block text-center border rounded border-outline text-[#45474c] font-mono text-[10px] uppercase font-bold hover:bg-surface-container active:opacity-75 cursor-pointer transition-colors"
                            >
                              Keep Last
                            </button>
                            <button
                              id="btn-drop-twins"
                              onClick={() => handleDeduplicate("drop-all")}
                              className="py-2 inline-block text-center border rounded border-red-300 text-red-600 font-mono text-[10px] uppercase font-bold hover:bg-red-50 active:opacity-75 cursor-pointer transition-colors"
                            >
                              Drop Twins
                            </button>
                          </div>
                        </div>

                      </div>
                    </div>

                  </div>
                )}

                {/* TAB: CARDINALITY & ENTROPY */}
                {activeTab === "entropy" && (
                  <div className="space-y-lg animate-fade-in">
                    
                    {/* Header Details */}
                    <div className="space-y-xs">
                      <h3 className="font-sans font-extrabold text-headline-sm text-primary">Entropy &amp; Cardinality Metrics</h3>
                      <p className="text-xs text-on-surface-variant">Measure key distinct variety classes across features to prevent embedding noise or flat constant traits.</p>
                    </div>

                    <div className="space-y-sm">
                      {currentDataset.columns.map((col, idx) => {
                        let entropyBadgeColor = "text-blue-700 bg-blue-100/50 border-blue-200";
                        if (col.entropyLevel === "Constant") entropyBadgeColor = "text-red-700 bg-red-100 border-red-200 font-bold";
                        else if (col.entropyLevel === "Low variety") entropyBadgeColor = "text-emerald-700 bg-emerald-100/50 border-emerald-200";
                        else if (col.entropyLevel === "High variety" && col.isCustomId) entropyBadgeColor = "text-amber-700 bg-amber-50 border-amber-200";

                        return (
                          <div key={idx} className="p-md bg-white border border-outline-variant/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-md justify-start">
                            
                            <div className="space-y-xs">
                              <div className="flex items-center gap-xs flex-wrap">
                                <span className="font-sans font-bold text-xs text-primary">{col.name}</span>
                                <span className="text-[9px] font-mono bg-surface-container py-0.5 px-1.5 rounded uppercase font-bold text-[#45474c]">{col.type}</span>
                                {col.isCustomId && (
                                  <span className="text-[9px] bg-indigo-50 border border-indigo-200 text-indigo-700 rounded px-1 font-mono font-medium leading-none">POSSIBLE UUID/ID</span>
                                )}
                              </div>
                              <p className="text-xs text-on-surface-variant max-w-lg leading-relaxed">{col.entropyDescription}</p>
                            </div>

                            <div className="text-right flex sm:flex-col items-center sm:items-end justify-between font-mono shrink-0 select-none">
                              <span className="text-[10px] text-outline">Uniques</span>
                              <span className="font-bold text-xs text-primary">{col.uniquesCount} distinct labels</span>
                              <span className={`inline-block border text-[9px] px-2 py-0.5 rounded-full mt-2 font-mono ${entropyBadgeColor}`}>
                                {col.entropyLevel}
                              </span>
                            </div>

                          </div>
                        );
                      })}
                    </div>

                  </div>
                )}

                {/* TAB: DISTRIBUTION SPREAD */}
                {activeTab === "distribution" && (
                  <div className="space-y-lg animate-fade-in">
                    
                    <div className="space-y-xs">
                      <h3 className="font-sans font-extrabold text-headline-sm text-primary">Dataset Distribution Spread</h3>
                      <p className="text-xs text-on-surface-variant">Click any column below to view numerical histograms, skewness indicators, or categorical counts charts.</p>
                    </div>

                    <div className="grid md:grid-cols-12 gap-md">
                      {/* Left: Columns lists selectors */}
                      <div className="md:col-span-4 bg-surface-container-low p-xs rounded-xl border border-outline-variant/60 space-y-xs max-h-[380px] overflow-y-auto select-none">
                        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider font-bold block p-2">Feature Selection</span>
                        {currentDataset.columns.map((col, idx) => {
                          const isSelected = selectedColumnForDist === col.name;
                          return (
                            <button
                              key={idx}
                              onClick={() => setSelectedColumnForDist(col.name)}
                              className={`w-full text-left font-mono p-sm rounded-lg text-xs leading-none transition-all flex items-center justify-between ${
                                isSelected
                                  ? "bg-[#091426] text-white"
                                  : "text-primary hover:bg-surface-container"
                              }`}
                            >
                              <span className="truncate flex-1 mr-xs font-bold font-mono">{col.name}</span>
                              <span className={`text-[8px] px-1 py-[2px] rounded uppercase leading-none ${isSelected ? "bg-[#006c49] text-white" : "bg-white border text-secondary"}`}>
                                {col.type}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Right: Render layout check of chosen column */}
                      <div className="md:col-span-8 p-md border border-outline-variant/50 rounded-xl space-y-md min-h-[300px]">
                        {(() => {
                          const col = currentDataset.columns.find(c => c.name === selectedColumnForDist);
                          if (!col) return <div className="text-center py-xl text-xs text-on-surface-variant">Select a feature from the column panel to investigate.</div>;

                          const isNumeric = col.type === "numeric";

                          return (
                            <div className="space-y-lg">
                              <div className="flex items-center justify-between border-b border-outline-variant/30 pb-sm">
                                <div className="space-y-xs">
                                  <h4 className="font-sans font-bold text-sm text-primary">{col.name}</h4>
                                  <p className="text-xs text-on-surface-variant">Type detected as numeric variables.</p>
                                </div>
                                {col.skewness && (
                                  <span className={`font-mono text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${col.skewness === "Mostly normal" ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-orange-800"}`}>
                                    {col.skewness}
                                  </span>
                                )}
                              </div>

                              {isNumeric ? (
                                <div className="grid md:grid-cols-2 gap-md">
                                  {/* Stats block */}
                                  <div className="space-y-xs font-mono select-none">
                                    <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block font-bold">Detailed Column Metrics</span>
                                    
                                    <div className="bg-surface-container-low p-md rounded-xl border border-outline-variant/40 space-y-sm text-xs">
                                      <div className="flex justify-between">
                                        <span className="text-[#45474c]">Mean Average:</span>
                                        <span className="font-bold text-primary font-mono">{col.mean}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-[#45474c]">Median Center:</span>
                                        <span className="font-bold text-primary font-mono">{col.median}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-[#45474c]">Std Deviation (σ):</span>
                                        <span className="font-bold text-primary font-mono">{col.stdDev}</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-[#45474c]">Range Boundaries:</span>
                                        <span className="font-bold text-primary font-mono">{col.min} to {col.max}</span>
                                      </div>
                                      <div className="flex justify-between border-t border-outline-variant/50 pt-xs">
                                        <span className="text-[#45474c]">Outliers Count:</span>
                                        <span className="font-bold text-red-600 font-mono">{col.outliersCount || 0} columns ({col.outliersPercentage}%)</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Custom responsive lightweight Histogram chart */}
                                  <div className="space-y-xs font-mono flex flex-col justify-between">
                                    <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block font-bold">Histogram Density Preview</span>
                                    
                                    <div className="bg-surface-container-low/70 border border-outline-variant/30 rounded-xl p-md h-36 flex items-end justify-between relative gap-1">
                                      {/* Illustrate mock density bars centered nicely since we serialize numeric samples */}
                                      {(() => {
                                        const values = currentDataset.records.map(r => Number(r[col.name])).filter(v => !isNaN(v));
                                        if (values.length === 0) return <div>No numerical spread.</div>;
                                        const minVal = col.min ?? 0;
                                        const maxVal = col.max ?? 100;
                                        const range = maxVal - minVal;
                                        const bucketCount = 8;
                                        const buckets = Array(bucketCount).fill(0);
                                        
                                        values.forEach(v => {
                                          const bIdx = Math.min(bucketCount - 1, Math.floor(((v - minVal) / (range || 1)) * bucketCount));
                                          buckets[bIdx]++;
                                        });

                                        const maxBucket = Math.max(...buckets) || 1;

                                        return buckets.map((count, i) => {
                                          const pct = (count / maxBucket) * 100;
                                          return (
                                            <div key={i} className="flex-1 flex flex-col items-center h-full justify-end group relative cursor-help">
                                              <div className="absolute bottom-full bg-primary text-white text-[9px] p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20 font-mono">
                                                {count} items
                                              </div>
                                              <div
                                                className="w-full bg-secondary-container rounded-t group-hover:bg-[#006c49] transition-all"
                                                style={{ height: `${Math.max(5, pct)}%` }}
                                              />
                                            </div>
                                          );
                                        });
                                      })()}
                                    </div>
                                    <div className="flex justify-between text-[9px] text-[#45474c] font-mono mt-xs select-none">
                                      <span>Min: {col.min}</span>
                                      <span>Max: {col.max}</span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                // Render Categorical horizontal value percentages
                                <div className="space-y-sm font-mono text-xs">
                                  <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block font-bold">Top Value Counts occurrences</span>
                                  
                                  {col.valueCounts && col.valueCounts.length > 0 ? (
                                    <div className="space-y-sm">
                                      {col.valueCounts.map((valObj, vIdx) => {
                                        const labelCount = valObj.count;
                                        const share = (labelCount / currentDataset.rowCount) * 100;

                                        return (
                                          <div key={vIdx} className="space-y-[4px]">
                                            <div className="flex justify-between items-center text-xs">
                                              <span className="font-bold text-primary truncate max-w-sm font-mono">{valObj.value || "[Empty cell]"}</span>
                                              <span className="text-[#45474c] shrink-0 font-mono">{labelCount} matches ({share.toFixed(1)}%)</span>
                                            </div>
                                            <div className="h-2 bg-surface-container rounded-full overflow-hidden">
                                              <div className="h-full bg-secondary rounded-full" style={{ width: `${share}%` }} />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="text-center py-xl text-on-surface-variant">High variety free text variables. Horizontal visualizer not available.</div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                  </div>
                )}

                {/* TAB: OUTLIERS */}
                {activeTab === "outliers" && (
                  <div className="space-y-lg animate-fade-in">
                    
                    {/* Header Details */}
                    <div className="space-y-xs">
                      <h3 className="font-sans font-extrabold text-headline-sm text-primary">Tukey Box Plot Outlier diagnostic</h3>
                      <p className="text-xs text-on-surface-variant">Pinpoint statistical deviates (rows violating the 1.5 * IQR variance fence) skewed models or ATS scoring matrices.</p>
                    </div>

                    <div className="space-y-md">
                      {currentDataset.columns.filter(c => c.type === "numeric").length === 0 ? (
                        <div className="text-center py-xl text-xs text-on-surface-variant">No numerical features found to trigger standard Tukey fences outliers diagnostic.</div>
                      ) : (
                        currentDataset.columns.filter(c => c.type === "numeric").map((col, idx) => {
                          const outliers = col.outliersCount ?? 0;
                          const rate = col.outliersPercentage ?? 0;

                          return (
                            <div key={idx} className="p-md bg-white border border-outline-variant/40 rounded-xl space-y-sm">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm border-b border-outline-variant/30 pb-xs select-none">
                                <div className="flex items-center gap-xs">
                                  <span className="font-semibold font-sans text-xs text-primary">{col.name} outlier review</span>
                                  <span className="text-[10px] bg-slate-100 text-slate-800 font-mono py-0.5 px-2 rounded">IQR IQR*1.5</span>
                                </div>
                                <span className={`font-mono text-xs font-bold font-mono ${outliers > 0 ? "text-amber-600 animate-pulse" : "text-emerald-700"}`}>
                                  {outliers} outliers detected ({rate}%)
                                </span>
                              </div>

                              <div className="grid md:grid-cols-12 gap-md">
                                {/* Box Plot Graphic Representation inside HTML */}
                                <div className="md:col-span-5 flex items-center justify-center bg-surface-container-low rounded-lg p-md py-sm select-none">
                                  <div className="w-full max-w-xs space-y-md">
                                    <div className="text-[10px] font-mono text-outline text-center">Schematic IQR distribution Box Fence</div>
                                    
                                    <div className="relative h-12 flex items-center justify-center">
                                      {/* Total range line */}
                                      <div className="absolute left-[5%] right-[5%] h-0.5 bg-outline-variant/80" />
                                      {/* Fence whiskers */}
                                      <div className="absolute left-[5%] h-4 w-0.5 bg-primary" />
                                      <div className="absolute right-[5%] h-4 w-0.5 bg-primary" />
                                      {/* Interquartile Box */}
                                      <div className="absolute left-[25%] right-[25%] h-8 bg-secondary-container border border-on-secondary-container/50 rounded flex items-center justify-center shadow-xs">
                                        {/* Median Mark Line */}
                                        <div className="w-0.5 h-8 bg-secondary" />
                                      </div>
                                      {/* Red dots representing outliers at extremes */}
                                      {outliers > 0 && (
                                        <>
                                          <div className="absolute left-[2%] w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                                          <div className="absolute left-[2%] w-2 h-2 rounded-full bg-red-600" />
                                          <div className="absolute right-[1%] w-2 h-2 rounded-full bg-red-600" />
                                        </>
                                      )}
                                    </div>

                                    <div className="flex justify-between text-[9px] text-[#45474c] font-mono px-xs">
                                      <span>Outlier Wall</span>
                                      <span>Q1 center</span>
                                      <span>Q3 center</span>
                                      <span>Outlier Wall</span>
                                    </div>
                                  </div>
                                </div>

                                {/* Right Lists of rows highlighted as outliers */}
                                <div className="md:col-span-7 space-y-xs font-mono text-xs">
                                  <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-wider block font-bold leading-none mb-1">Target outlier candidates (First 8):</span>
                                  
                                  <div className="bg-surface-container-closest max-h-[140px] overflow-y-auto border border-outline-variant rounded-xl p-xs space-y-xs">
                                    {col.outlierIndices && col.outlierIndices.length > 0 ? (
                                      col.outlierIndices.slice(0, 8).map((rIdx, oiIdx) => {
                                        const rowObj = currentDataset.records[rIdx];
                                        if (!rowObj) return null;
                                        return (
                                          <div key={oiIdx} className="p-sm bg-surface-container-low border border-outline-variant/40 rounded-lg text-xs flex justify-between items-center font-mono hover:bg-red-50/20 transition-colors">
                                            <span className="font-bold text-primary font-mono">
                                              Row {rIdx + 1}:{" "}
                                              <span className="font-normal text-on-surface-variant font-mono truncate max-w-xs inline-block align-bottom">
                                                {JSON.stringify(rowObj).replace(/^\{|\}$/g, "").slice(0, 45)}...
                                              </span>
                                            </span>
                                            <div className="flex items-center gap-2">
                                              <code className="text-[11px] font-bold text-red-600 font-mono bg-red-100/50 px-1.5 py-0.5 rounded">
                                                {rowObj[col.name]}
                                              </code>
                                              <button
                                                onClick={() => handleExcludeRow(rIdx, `Extreme outlier in ${col.name}`)}
                                                className="p-1 rounded bg-transparent hover:bg-red-100 hover:text-red-700 text-on-surface-variant hover:scale-105 transition-all cursor-pointer"
                                                title="Exclude outlying row"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="text-center text-xs py-lg text-[#006c49]">No anomalous outliers detected for this numeric array scale. Standard model weights are highly stable.</div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                  </div>
                )}

                {/* TAB: AI REPORT & PROMPT DESIGNER */}
                {activeTab === "ai-audit" && (
                  <div className="animate-fade-in">
                    <AIPromptPlayground dataset={currentDataset} />
                  </div>
                )}

              </div>
            </div>

            {/* Export & Command Lines Console Actions */}
            <div className="bg-white p-md md:p-lg border border-outline-variant/50 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-md select-none">
              <div className="space-y-xs">
                <h4 className="font-sans font-bold text-[#091426] text-sm">Download Verified Diagnostics Outputs</h4>
                <p className="text-xs text-on-surface-variant max-w-xl">Use the actions to the right to either copy textual data summary variables formatted for ML notebooks or export the complete audited JSON diagnostic payload file.</p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-xs">
                <button
                  onClick={handleCopySummaryText}
                  className="w-full sm:w-auto px-md py-sm border text-[#45474c] rounded-lg text-xs font-sans font-semibold hover:bg-surface-container active:scale-97 transition-all flex items-center justify-center gap-xs"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedText ? "Copied!" : "Copy Clipboard Summary"}
                </button>
                <button
                  onClick={handleDownloadJSONReport}
                  className="w-full sm:w-auto px-md py-md bg-[#091426] text-white rounded-lg text-xs font-sans font-semibold hover:bg-[#1e293b] active:scale-97 transition-all flex items-center justify-center gap-xs shadow-sm shadow-primary/10"
                >
                  <Download className="w-3.5 h-3.5" /> Download Schema Audit JSON
                </button>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* FOOTER */}
      <footer className="bg-white border-t border-outline-variant/60 py-md md:py-lg select-none">
        <div className="max-w-7xl mx-auto px-md md:px-lg flex flex-col md:flex-row items-center justify-between gap-md text-xs text-on-surface-variant font-mono">
          <div className="flex items-center gap-xs">
            <FileSpreadsheet className="w-4 h-4 text-[#006c49]" />
            <span className="font-sans font-bold text-primary text-xs">DataHealth Inspector</span>
            <span className="text-[10px] text-outline text-[9px]">© 2026 CLI Audit Suite. Clinical Precision for Data Environments.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-md text-[10px] font-mono">
            <a href="#ai-playground" className="hover:text-secondary underline decoration-transparent hover:decoration-secondary">Prompt Guidelines</a>
            <a href="#landing" onClick={() => setCurrentDataset(null)} className="hover:text-secondary underline decoration-transparent hover:decoration-secondary">Diagnostics Specs</a>
            <span className="px-2 py-[2.5px] rounded bg-surface-container text-[#00714d] border border-[#6cf8bb]">V1.2.0 Active</span>
          </div>
        </div>
      </footer>

      {/* FLOAT SUCCESS TOAST OVERLAY */}
      {successToast && (
        <div id="success-toast" className="fixed bottom-5 right-5 z-50 bg-[#091426] text-white p-sm px-md rounded-xl shadow-xl border border-white/10 flex items-center gap-sm animate-fade-in font-sans text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 fill-[#091426]" />
          <span className="font-sans font-medium">{successToast}</span>
          <button onClick={() => setSuccessToast(null)} className="ml-xs hover:text-red-400 p-1 shrink-0 cursor-pointer font-sans text-xs leading-none">⨉</button>
        </div>
      )}

    </div>
  );
}
