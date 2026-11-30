
import express from "express";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

// Anthropic settings
const API_KEY = process.env.ANTHROPIC_API_KEY;
const DEFAULT_MODEL =
  process.env.ANTHROPIC_MODEL || "claude-haiku-4-5";
const DEEP_MODEL =
  process.env.ANTHROPIC_MODEL_DEEP || "claude-sonnet-4-6";

app.use(express.json({ limit: "24kb" }));
app.use(express.static("public", { extensions: ["html"] }));

// Lightweight per-IP throttle
const requests = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;

app.use("/api", (req, res, next) => {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const recent = (requests.get(ip) || []).filter(
    (time) => now - time < WINDOW_MS
  );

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
  res.json({
    ok: true,
    aiConfigured: Boolean(API_KEY),
    provider: "anthropic"
  });
});

app.post("/api/ai", async (req, res) => {
  if (!API_KEY) {
    return res.status(503).json({
      code: "not_configured",
      error: "The site owner has not configured the AI service."
    });
  }

  const { prompt, modelTier = "default" } = req.body || {};

  if (
    typeof prompt !== "string" ||
    !prompt.trim() ||
    prompt.length > 18_000
  ) {
    return res.status(400).json({
      code: "invalid_prompt",
      error: "A valid prompt is required."
    });
  }

  const model =
    modelTier === "complex" ? DEEP_MODEL : DEFAULT_MODEL;

  try {
    const upstream = await fetch(
      "https://api.anthropic.com/v1/messages",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": API_KEY,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          max_tokens: 2200,
          messages: [
            {
              role: "user",
              content: prompt
            }
          ]
        })
      }
    );

    const payload = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      console.error(
        "Anthropic API error:",
        upstream.status,
        payload?.error?.type || "unknown",
        payload?.error?.message || "No details"
      );

      return res.status(
        upstream.status === 429 ? 429 : 502
      ).json({
        code: upstream.status === 429
          ? "rate_limited"
          : "upstream_error",
        error: upstream.status === 429
          ? "The AI service is busy. Wait a moment and try again."
          : "The AI service could not complete that request."
      });
    }

    const text = (payload.content || [])
      .filter((block) => block.type === "text")
      .map((block) => block.text || "")
      .join("\n")
      .trim();

    if (!text) {
      throw new Error("Anthropic returned an empty response");
    }

    // The game asks the AI to return JSON.
    // Remove optional Markdown fences if present.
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
      const starts = [firstObject, firstArray].filter(
        (n) => n >= 0
      );

      const start = starts.length
        ? Math.min(...starts)
        : -1;

      const end = Math.max(
        cleaned.lastIndexOf("}"),
        cleaned.lastIndexOf("]")
      );

      if (start < 0 || end < start) {
        throw new Error("Model did not return valid JSON");
      }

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
