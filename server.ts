import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const isProd = process.env.NODE_ENV === "production";
const PORT = 3000;

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: "15mb" }));

  // Shared lazy getter
  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
      throw new Error("GEMINI_API_KEY environment variable is missing. Please configure it in the Secrets panel in Google AI Studio.");
    }
    return new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  // API Endpoints
  app.get("/api/health", (req, res) => {
    res.json({ status: "healthy", timestamp: new Date().toISOString() });
  });

  app.get("/api/verify-gemini", async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        return res.json({
          success: false,
          status: "missing",
          message: "No Gemini API Key detected. Please configure a valid GEMINI_API_KEY in the Secrets panel in Google AI Studio Settings."
        });
      }

      const client = getGeminiClient();
      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: "Respond with the single word: ServiceOnline",
      });

      if (response && response.text) {
        return res.json({
          success: true,
          status: "active",
          message: "Gemini API is active and fully functional. Connected to gemini-3.5-flash!"
        });
      } else {
        return res.json({
          success: false,
          status: "error",
          message: "Connected to Gemini API but received an empty response. Verify model permissions or key quota."
        });
      }
    } catch (error: any) {
      console.error("Gemini Verification Error:", error);
      return res.json({
        success: false,
        status: "error",
        message: error.message || "Connection failed. Please verify that your API key is correct and not rate-limited."
      });
    }
  });

  app.post("/api/ai-analyze", async (req: express.Request, res: express.Response) => {
    try {
      const { datasetSummary, systemPrompt, userTemplate, temperature } = req.body;

      if (!datasetSummary) {
        return res.status(400).json({ error: "No dataset summary provided for analysis." });
      }

      // Check if GEMINI_API_KEY is available
      const apiKey = process.env.GEMINI_API_KEY;
      const isKeyMissing = !apiKey || apiKey === "MY_GEMINI_API_KEY";

      if (isKeyMissing) {
        // Return a graceful explanation + diagnostic if no API key is set
        return res.status(200).json({
          success: false,
          isSimulation: true,
          text: `### ⚠️ No API Key Detected (Local Demo Simulation)

To unlock live, production-grade audits powered by **Gemini 3.5 Flash**, please add your **GEMINI_API_KEY** in the secrets panel of AI Studio. 

Based on the prompt configuration, here is a deterministic, template-based audit of your dataset:

#### 1. Downstream AI & LLM training risks
- **Missing Values**: The rows with incomplete cells can cause embedding drift or bias when utilizing vector encoders.
- **Cardinals vs IDs**: Highly unique variables detected would act as noise rather than signals during training.
- **Outliers**: Extreme values in quantitative columns can significantly skew standard scaling or normalization modules.

#### 2. Recruiter / Hiring Integrity audit next steps
- Run null-imputation on columns with low-risk empty ratios.
- Standardize categorical keys representing job roles, locations, or qualification labels to avoid high semantic entropy.
- Investigate duplicate candidate profiles based on the selected composite keys.`,
          promptSent: `[Not Sent To Server] System Prompt: "${systemPrompt || "Default"}"\n\nUser Prompt: "${userTemplate || "Default"}"`,
        });
      }

      const client = getGeminiClient();

      let finalUserPrompt = userTemplate || "Review this data quality metrics summary:";
      if (finalUserPrompt.includes("{{JSON_SUMMARY}}")) {
        finalUserPrompt = finalUserPrompt.replace("{{JSON_SUMMARY}}", JSON.stringify(datasetSummary, null, 2));
      } else {
        finalUserPrompt = `${finalUserPrompt}\n\nDataset Summary Statistics:\n${JSON.stringify(datasetSummary, null, 2)}`;
      }

      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: finalUserPrompt,
        config: {
          systemInstruction: systemPrompt || "You are an expert Data Integrity and Quality Lead.",
          temperature: temperature !== undefined ? Number(temperature) : 0.2,
        },
      });

      return res.json({
        success: true,
        text: response.text,
        promptSent: finalUserPrompt,
      });
    } catch (error: any) {
      console.error("Error calling Gemini API:", error);
      return res.status(500).json({
        success: false,
        error: error.message || "An error occurred while generating the data analysis.",
      });
    }
  });

  // Vite Integration
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running on http://localhost:${PORT} in ${isProd ? "production" : "development"} mode`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to seed server:", err);
});
