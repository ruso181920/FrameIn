# Backend configuration

Set `MONGODB_URI` before starting the server. `GEMINI_API_KEY` enables meeting summaries, and
`DEEPGRAM_API_KEY` enables live captions.

For deployment, set `FRONTEND_ORIGINS` to the comma-separated, exact origin(s) of the frontend
(for example, `https://framein.example.com`). It defaults to `http://localhost:5173` for local
development. Authenticated users send their account token in the `Authorization` header; guest
summary links use a per-summary access token instead.
