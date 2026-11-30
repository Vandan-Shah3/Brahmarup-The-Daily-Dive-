import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.GEMINI_API_KEY;
const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const DEEP_MODEL = process.env.GEMINI_MODEL_DEEP || "gemini-3.1-pro-preview";

app.use(express.json({ limit: "24kb" }));
app.use(express.static("public", { extensions: ["html"] }));

// Lightweight per-IP throttle. For a larger public launch, use a shared
// rate-limit store and add stronger abuse protection.
const requests = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;

app.use("/api", (req, res, next) => {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const recent = (requests.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    return res.status(429).json({
      code: "rate_limited",
      error: "Too many AI requests. Wait a minute and try again."
    });
  }
  recent.push(now);
  requests.set(ip, recent);
  next();
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(API_KEY), provider: "gemini" });
});

app.post("/api/ai", async (req, res) => {
  if (!API_KEY) {
    return res.status(503).json({
      code: "not_configured",
      error: "The site owner has not configured the AI service."
    });
  }

  const { prompt, modelTier = "default" } = req.body || {};
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 18_000) {
    return res.status(400).json({
      code: "invalid_prompt",
      error: "A valid prompt is required."
    });
  }

  // Use Gemini Flash for normal generation and quick judging. The deeper
  // answer check can use a stronger model configured by the site owner.
  const model = modelTier === "complex" ? DEEP_MODEL : DEFAULT_MODEL;

  try {
    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": API_KEY
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            maxOutputTokens: 2200
          }
        })
      }
    );

    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      console.error("Gemini API error:", upstream.status, payload?.error?.status || "unknown");
      return res.status(upstream.status === 429 ? 429 : 502).json({
        code: upstream.status === 429 ? "rate_limited" : "upstream_error",
        error: upstream.status === 429
          ? "The AI service is busy. Wait a moment and try again."
          : "The AI service could not complete that request."
      });
    }

    const text = (payload.candidates?.[0]?.content?.parts || [])
      .map((part) => part.text || "")
      .join("\n")
      .trim();

    // The game prompts Gemini to return JSON. Strip optional Markdown fences
    // as a fallback in case a model ignores the JSON response setting.
    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    let result;
    try {
      result = JSON.parse(cleaned);
    } catch {
      const firstObject = cleaned.indexOf("{");
      const firstArray = cleaned.indexOf("[");
      const starts = [firstObject, firstArray].filter((n) => n >= 0);
      const start = starts.length ? Math.min(...starts) : -1;
      const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
      if (start < 0 || end < start) throw new Error("Model did not return JSON");
      result = JSON.parse(cleaned.slice(start, end + 1));
    }

    return res.json({ result });
  } catch (error) {
    console.error("AI route error:", error.message);
    return res.status(502).json({
      code: "invalid_ai_response",
      error: "The AI returned an unreadable response. Please retry."
    });
  }
});

app.listen(PORT, () => {
  console.log(`Brahmarup is running on http://localhost:${PORT}`);
});
