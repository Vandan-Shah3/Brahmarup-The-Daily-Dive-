# Brahmarup · the daily dive

A repo-ready, independently hosted version of the uploaded Brahmarup HTML game, using Google's Gemini API for AI question generation and answer judging.

## What changed

- Preserved the original single-page game, styling, depth animation, tiers, scoring, daily dive, unlimited mode, and built-in question bank.
- Removed the Claude Artifact-only `claude.use("sample")` integration.
- Replaced AI prompt generation and answer judging with calls to this project's `/api/ai` endpoint.
- Added a server-side Google Gemini API integration. The API key stays on the server and is never sent to the browser.
- Uses Gemini Flash for normal question generation and quick answer checks, and a configurable stronger model for deeper checks.
- Added basic per-IP request throttling and friendly setup errors.

## Run locally

1. Install Node.js 20 or newer.
2. In this folder, run `npm install`.
3. Copy `.env.example` to `.env`.
4. Add your own Gemini API key to `.env`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

The AI will not work until a valid Gemini API key is configured. Do not commit `.env` or share your API key.

## Deploy

Deploy this folder to a Node.js host that supports environment variables and server-side routes. For Render, use:

- Build command: `npm install`
- Start command: `npm start`
- `GEMINI_API_KEY` (required; private secret)
- `GEMINI_MODEL` (optional; defaults to `gemini-3.8-flash`)
- `GEMINI_MODEL_DEEP` (optional; defaults to `gemini-3.1-pro-preview`)

The server calls Gemini from the backend. Visitors do not need their own Gemini accounts, but API usage is tied to the project owner's Google AI Studio account and may be subject to quotas or charges. Check usage and billing settings before sharing widely.

## Important before public launch

This is a migration starter, not a deployed public service. It has not been live-tested with a Gemini API key. The included in-memory throttle is a basic first layer; a public launch should add persistent/shared rate limiting, monitoring, abuse protection, and spend limits. Consider adding an authentication or access-code option if the game is intended only for a known group.

## Open-source publishing

You can create a GitHub repository and upload this project. Choose a license only after deciding how you want others to reuse the game. Review the BAPS names/content and any assets or branding before choosing a license.
