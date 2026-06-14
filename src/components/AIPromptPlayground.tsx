import React, { useState, useEffect } from "react";
import { Dataset, PlayGroundPrompt } from "../types";
import { Sparkles, Sliders, Copy, RefreshCw, AlertTriangle, Check, BookOpen, User, BrainCircuit, Activity, CheckCircle2 } from "lucide-react";

interface AIPromptPlaygroundProps {
  dataset: Dataset;
}

const PRESET_PROMPTS = [
  {
    id: "recruiter",
    name: "Recruiting Integrity Audit",
    icon: User,
    description: "Evaluates candidates database for screening fairness, duplicate profile risk, and standard recruiter bias.",
    systemPrompt: "You are an expert Talent Operations Auditor and Prompt Architect. Evaluate the dataset summary specifically for hiring and recruiting integrity. Identify anomalies like extreme years-of-experience outliers relative to role types, potential duplicates skewing response times, and missing contact or score details that might violate screening protocols. Provide clear, supportive recommendations with bullet points in clean, human-centric language.",
    userTemplate: "Review the candidate database health check outputs here:\n\n{{JSON_SUMMARY}}\n\nExplain: \n1. Primary risks for automatic ATS integration or hiring manager filters.\n2. Three concrete, low-fuss remedial instructions to clean up this specific candidate pool."
  },
  {
    id: "ml-scientist",
    name: "ML Predictive Fairness Tracker",
    icon: BrainCircuit,
    description: "Focuses on training data bias, vector representation leakage, custom ID drift, and skewness correction.",
    systemPrompt: "You are an elite Lead ML Scientist and Data Quality Auditor. Audit the numerical and categorical stats of this dataset summary. Advise on potential training hazards for standard neural networks or XGBoost models: e.g. how high-skewness in numerical inputs can warp standard min-max scalers, the impact of high-cardinality keys on dimensional expansion, and warnings about missing value imputed biases. Use technical, rigorous terminology.",
    userTemplate: "Perform an advanced ML-centric diagnostic on this data matrix:\n\n{{JSON_SUMMARY}}\n\nRecommend exact pre-modeling transforms and highlight distribution risks."
  },
  {
    id: "quick-remedy",
    name: "Immediate Data-Ops Fixer",
    icon: Sliders,
    description: "Generates quick scripts, SQL imputation tips, and rapid manual clean-up guidelines.",
    systemPrompt: "You are a senior Lead Data Engineer. Audit this metadata and output immediate remedial commands, database SQL syntax to clean up values, or rapid Python pandas lines to deal with duplication and missing cells.",
    userTemplate: "Identify the critical and warning flags in this data overview:\n\n{{JSON_SUMMARY}}\n\nOutput a bulleted checklist of clean-up items followed by short, executable Python Pandas snippet examples to resolve them."
  }
];

export default function AIPromptPlayground({ dataset }: AIPromptPlaygroundProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>("recruiter");
  const [systemPrompt, setSystemPrompt] = useState<string>(PRESET_PROMPTS[0].systemPrompt);
  const [userTemplate, setUserTemplate] = useState<string>(PRESET_PROMPTS[0].userTemplate);
  const [temperature, setTemperature] = useState<number>(0.2);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [apiResult, setApiResult] = useState<{ success: boolean; text?: string; error?: string; promptSent?: string; isSimulation?: boolean } | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);

  const [keyVerifyStatus, setKeyVerifyStatus] = useState<{
    status: "idle" | "verifying" | "active" | "missing" | "error";
    message: string;
  }>({ status: "idle", message: "" });

  const runVerification = async () => {
    setKeyVerifyStatus({ status: "verifying", message: "Querying secure API connection..." });
    try {
      const res = await fetch("/api/verify-gemini");
      const data = await res.json();
      if (data.success && data.status === "active") {
        setKeyVerifyStatus({ status: "active", message: data.message });
      } else if (data.status === "missing") {
        setKeyVerifyStatus({ status: "missing", message: data.message });
      } else {
        setKeyVerifyStatus({ status: "error", message: data.message || "Unknown verification status." });
      }
    } catch (err: any) {
      setKeyVerifyStatus({ status: "error", message: "Failed to reach verification endpoint." });
    }
  };

  useEffect(() => {
    runVerification();
  }, []);

  // Formulate the stats payload to make it compact but highly informative
  const getCleanSummaryPayload = () => {
    return {
      fileName: dataset.name,
      totalRows: dataset.rowCount,
      totalColumns: dataset.colCount,
      overallHealthScore: dataset.healthScore,
      duplicateStats: {
        checkedKeys: dataset.duplicateInfo.selectedKeys,
        duplicateCount: dataset.duplicateInfo.duplicateCount,
        duplicatePercentage: dataset.duplicateInfo.duplicatePercentage.toFixed(1) + "%"
      },
      columnsDiagnostic: dataset.columns.map(col => ({
        name: col.name,
        detectedType: col.type,
        missingRate: col.missingPercentage.toFixed(1) + "%",
        uniqueValues: col.uniquesCount,
        entropyLevel: col.entropyLevel,
        isSuspiciousKey: col.entropyLevel === "Constant" || col.isCustomId,
        ...(col.type === "numeric" ? {
          numericalStatsSummary: {
            mean: col.mean,
            median: col.median,
            skewness: col.skewness,
            outliersCount: col.outliersCount,
            outliersPercentage: col.outliersPercentage ? col.outliersPercentage + "%" : "0%"
          }
        } : {})
      })),
      flaggedIssuesCount: {
        critical: dataset.issues.critical.length,
        warnings: dataset.issues.warnings.length,
        info: dataset.issues.infos.length
      }
    };
  };

  const selectPreset = (preset: typeof PRESET_PROMPTS[0]) => {
    setSelectedPresetId(preset.id);
    setSystemPrompt(preset.systemPrompt);
    setUserTemplate(preset.userTemplate);
  };

  const handleRunAudit = async () => {
    setIsLoading(true);
    setApiResult(null);
    try {
      const summaryPayload = getCleanSummaryPayload();

      const response = await fetch("/api/ai-analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          datasetSummary: summaryPayload,
          systemPrompt,
          userTemplate,
          temperature,
        }),
      });

      const data = await response.json();
      setApiResult(data);
    } catch (err: any) {
      console.error(err);
      setApiResult({
        success: false,
        error: "Failed to establish communication with the verification server. Ensure the server task is running.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (text: string, flag: "res" | "prompt") => {
    navigator.clipboard.writeText(text);
    if (flag === "res") {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  // Build the compiled prompt view instantly for the user to understand "parameter formulation"
  const payloadJsonStr = JSON.stringify(getCleanSummaryPayload(), null, 2);
  const currentCompiledPrompt = userTemplate.replace("{{JSON_SUMMARY}}", payloadJsonStr);

  return (
    <div id="ai-playground" className="space-y-lg animate-fade-in">
      <div className="bg-gradient-to-r from-primary-container/20 to-secondary-container/10 p-lg rounded-xl border border-primary-container/10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div>
            <div className="flex items-center gap-sm mb-xs">
              <span className="p-1 px-2 rounded-full bg-secondary-container text-on-secondary-container text-label-sm font-label-sm flex items-center gap-xs">
                <Sparkles className="w-3 h-3 animate-pulse" /> PROMPT ENGINEER SUITE
              </span>
            </div>
            <h3 className="text-headline-sm font-sans font-semibold text-primary">AI Audit Prompt Architect</h3>
            <p className="text-body-md text-on-surface-variant max-w-2xl">
              Inspect, customize, and optimize the system prompts sent to Gemini 3.5 Flash. Tweak raw parameters to understand how specialized instructions alter the output quality.
            </p>
          </div>
        </div>
      </div>

      {/* Gemini Integration Diagnostics Banner */}
      <div className={`p-sm font-sans text-xs rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-sm transition-all ${
        keyVerifyStatus.status === "verifying" ? "bg-amber-50/50 border-amber-200 text-amber-900" :
        keyVerifyStatus.status === "active" ? "bg-emerald-50/40 border-emerald-200 text-emerald-950 animate-pulse-subtle" :
        keyVerifyStatus.status === "missing" ? "bg-amber-50 border-amber-200 text-amber-900" :
        "bg-red-55 border-red-200 text-red-950"
      }`}>
        <div className="flex items-start sm:items-center gap-sm">
          <div className="mt-0.5 sm:mt-0 shrink-0">
            {keyVerifyStatus.status === "verifying" && <RefreshCw className="w-4 h-4 text-amber-600 animate-spin" />}
            {keyVerifyStatus.status === "active" && <CheckCircle2 className="w-4 h-4 text-emerald-600 fill-white" />}
            {keyVerifyStatus.status === "missing" && <AlertTriangle className="w-4 h-4 text-amber-600" />}
            {keyVerifyStatus.status === "error" && <AlertTriangle className="w-4 h-4 text-red-600" />}
          </div>
          <div>
            <div className="font-sans font-bold flex items-center gap-1.5">
              Gemini API Key Connection Check: 
              <span className={`px-1.5 py-0.2 rounded text-[10px] uppercase font-mono tracking-wider font-extrabold ${
                keyVerifyStatus.status === "active" ? "bg-emerald-100 text-emerald-800" :
                keyVerifyStatus.status === "verifying" ? "bg-amber-100 text-amber-800" :
                keyVerifyStatus.status === "missing" ? "bg-amber-100 text-amber-850" :
                "bg-red-100 text-red-800"
              }`}>
                {keyVerifyStatus.status}
              </span>
            </div>
            <p className="text-on-surface-variant font-sans text-[11px] leading-tight mt-[2px]">
              {keyVerifyStatus.message || "Initializing API check..."}
            </p>
          </div>
        </div>
        <button
          onClick={runVerification}
          disabled={keyVerifyStatus.status === "verifying"}
          className="self-end sm:self-auto px-2.5 py-1 text-[10px] font-mono uppercase bg-white border border-outline-variant hover:bg-slate-50 disabled:opacity-50 text-[#1b1b1d] rounded-md font-bold transition-all shadow-sm shrink-0 flex items-center gap-1.5 cursor-pointer"
        >
          <Activity className="w-3.5 h-3.5" /> Test Key Connection
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-lg">
        {/* Left Side: Playground Controller */}
        <div className="lg:col-span-6 space-y-md">
          <div className="bg-surface-container-lowest p-md rounded-xl border border-outline-variant space-y-md">
            <div>
              <label className="block text-label-md font-bold uppercase tracking-wider text-primary mb-xs">
                1. Select Persona Preset
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                {PRESET_PROMPTS.map((preset) => {
                  const IconComp = preset.icon;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => selectPreset(preset)}
                      className={`p-sm rounded-lg border text-left transition-all flex flex-col gap-xs ${
                        selectedPresetId === preset.id
                          ? "border-secondary bg-secondary-container/10 ring-1 ring-secondary"
                          : "border-outline-variant hover:bg-surface-container-low"
                      }`}
                    >
                      <div className="flex items-center gap-xs">
                        <IconComp className={`w-4 h-4 ${selectedPresetId === preset.id ? "text-secondary" : "text-on-surface-variant"}`} />
                        <span className="font-sans font-semibold text-body-md text-primary">{preset.name.split(" ")[0]}</span>
                      </div>
                      <span className="text-[11px] text-on-surface-variant leading-tight line-clamp-2">{preset.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-sm">
              <div className="flex justify-between items-center">
                <label className="block text-label-md font-bold uppercase tracking-wider text-primary">
                  2. System Instructions
                </label>
                <span className="text-xs text-on-surface-variant font-mono">systemInstruction</span>
              </div>
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={4}
                className="w-full p-sm bg-surface-container-low border border-outline-variant rounded-lg text-body-md font-sans text-primary focus:outline-2 focus:outline-primary transition-all"
                placeholder="Give the model a specific persona..."
              />
            </div>

            <div className="space-y-sm">
              <div className="flex justify-between items-center">
                <label className="block text-label-md font-bold uppercase tracking-wider text-primary">
                  3. Prompt User Template
                </label>
                <span className="text-xs text-on-surface-variant font-mono">userTemplate</span>
              </div>
              <p className="text-xs text-on-surface-variant">
                The macro <code className="px-1 bg-surface-container-high rounded text-error font-mono font-bold">{"{{JSON_SUMMARY}}"}</code> is dynamically injected with the structured statistics of your CSV dataset below.
              </p>
              <textarea
                value={userTemplate}
                onChange={(e) => setUserTemplate(e.target.value)}
                rows={5}
                className="w-full p-sm bg-surface-container-low border border-outline-variant rounded-lg text-body-md font-mono text-primary focus:outline-2 focus:outline-primary transition-all"
                placeholder="Formulate your prompt instruction..."
              />
            </div>

            <div className="pt-sm border-t border-outline-variant/50">
              <div className="flex justify-between items-center mb-xs">
                <span className="text-label-md font-bold text-primary flex items-center gap-xs">
                  Temperature: <span className="font-mono text-secondary">{temperature}</span>
                </span>
                <span className="text-xs text-on-surface-variant font-sans">Controls model creativity</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="1.0"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-secondary"
              />
            </div>

            <button
              onClick={handleRunAudit}
              disabled={isLoading}
              className="w-full py-md bg-secondary text-on-secondary rounded-lg font-headline-sm hover:opacity-95 transition-all flex items-center justify-center gap-sm disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  Generating AI Audit Insights...
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5 fill-current" />
                  Request AI Audit Report
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Side: Compiled prompt viewer or live result */}
        <div className="lg:col-span-6 space-y-md">
          {/* Prompt parameter mapping proof */}
          <div className="bg-surface-container p-md rounded-xl border border-outline-variant space-y-sm">
            <div className="flex justify-between items-center">
              <h4 className="text-label-md font-bold uppercase tracking-wider text-primary">Formatted LLM Context</h4>
              <button
                onClick={() => handleCopy(currentCompiledPrompt, "prompt")}
                className="text-xs text-secondary hover:underline flex items-center gap-xs"
              >
                {copiedPrompt ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedPrompt ? "Copied!" : "Copy Full Prompt"}
              </button>
            </div>
            <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-lg p-sm h-36 overflow-y-auto">
              <pre className="text-[11px] font-mono whitespace-pre-wrap text-[rgba(27,27,29,0.9)]">
                <span className="text-secondary font-bold font-mono">{"// INJECTED DATASET STATS TRANSMITTED"}</span>
                {"\n"}{currentCompiledPrompt}
              </pre>
            </div>
          </div>

          {/* Prompt answer */}
          <div className="p-lg bg-surface-container-lowest border border-outline-variant rounded-xl min-h-[290px] flex flex-col justify-between relative overflow-hidden">
            {/* Live indicator */}
            <div className="absolute top-0 right-0 w-24 h-24 bg-secondary/5 rounded-full blur-2xl pointer-events-none" />

            <div>
              <div className="flex justify-between items-center pb-sm border-b border-outline-variant/40 mb-md">
                <div className="flex items-center gap-xs">
                  <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                  <span className="font-sans font-semibold text-body-md text-primary text-sm">Audit Evaluation Report</span>
                </div>
                {apiResult && (
                  <button
                    onClick={() => handleCopy(apiResult.text || "", "res")}
                    className="text-xs text-secondary hover:underline flex items-center gap-xs"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy Report
                  </button>
                )}
              </div>

              {!apiResult && !isLoading && (
                <div className="flex flex-col items-center justify-center text-center py-xl text-on-surface-variant space-y-sm">
                  <Sliders className="w-10 h-10 text-outline" />
                  <h5 className="font-semibold text-primary">Playground Silent</h5>
                  <p className="text-xs max-w-sm">
                    Customize the instructions to the left, then click <strong>"Request AI Audit Report"</strong> to trigger the prompt engineering validation sequence via the Gemini endpoint.
                  </p>
                </div>
              )}

              {isLoading && (
                <div className="flex flex-col items-center justify-center text-center py-xl text-on-surface-variant space-y-sm">
                  <div className="w-8 h-8 rounded-full border-4 border-secondary border-t-transparent animate-spin" />
                  <h5 className="font-semibold text-primary">Generating Report Insights...</h5>
                  <p className="text-xs max-w-sm italic">
                    AI is reviewing your dataset entropy weights, checking duplicate groupings, and evaluating downstream feature drift risks. Wait up to 3 seconds...
                  </p>
                </div>
              )}

              {apiResult && (
                <div className="text-body-md text-primary leading-relaxed font-sans space-y-md overflow-y-auto max-h-[380px] pr-xs">
                  {apiResult.isSimulation && (
                    <div className="bg-error-container/20 border border-error/20 rounded-lg p-sm pb-xs text-xs text-on-error-container space-y-xs">
                      <div className="flex items-center gap-xs font-semibold text-error">
                        <AlertTriangle className="w-4 h-4 text-error" /> Demo Simulation Mode
                      </div>
                      <p>
                        Since your `GEMINI_API_KEY` is not added to Secrets, this system prompt playground displays a simulated, highly structure-authentic response mapped back to files to illustrate compliance. Add a valid developer key to trigger the actual Gemini API.
                      </p>
                    </div>
                  )}
                  <div className="markdown-body text-sm font-sans prose prose-indigo max-w-none text-on-surface">
                    {/* Render basic markdown blocks beautifully */}
                    {apiResult.text?.split("\n").map((line, idx) => {
                      if (line.startsWith("### ")) {
                        return <h4 key={idx} className="font-sans font-bold text-base text-primary mt-md mb-xs">{line.replace("### ", "")}</h4>;
                      }
                      if (line.startsWith("## ")) {
                        return <h3 key={idx} className="font-sans font-bold text-lg text-primary mt-md mb-sm border-b pb-xs">{line.replace("## ", "")}</h3>;
                      }
                      if (line.startsWith("# ")) {
                        return <h2 key={idx} className="font-sans font-bold text-xl text-primary mt-lg mb-sm">{line.replace("# ", "")}</h2>;
                      }
                      if (line.trim().startsWith("- ") || line.trim().startsWith("* ")) {
                        return (
                          <li key={idx} className="ml-md list-disc text-sm text-on-surface-variant py-[2px]">
                            {/* Simple bold text parser in bullets */}
                            {line.trim().replace(/^[-*]\s+/, "").split("**").map((part, pIdx) => (
                              pIdx % 2 === 1 ? <strong key={pIdx} className="text-primary font-bold font-sans">{part}</strong> : part
                            ))}
                          </li>
                        );
                      }
                      if (line.trim() === "") {
                        return <div key={idx} className="h-2" />;
                      }
                      return (
                        <p key={idx} className="text-sm font-sans text-on-surface-variant leading-relaxed">
                          {line.split("**").map((part, pIdx) => (
                            pIdx % 2 === 1 ? <strong key={pIdx} className="text-primary font-bold font-sans">{part}</strong> : part
                          ))}
                        </p>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-md pt-sm border-t border-outline-variant/40 flex justify-between items-center text-[11px] text-on-surface-variant font-mono">
              <span>Status: {isLoading ? "RUNNING" : apiResult ? "COMPLETED" : "READY"}</span>
              <span>Model: gemini-3.5-flash</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
