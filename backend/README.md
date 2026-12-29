# Safar Backend (Render)

Standalone Express API for Safar. Serves:

- `GET /` — Service status
- `GET /api/health` — Health check (`{ ok: true, uptime }`)
- `POST /api/quote` — Daily Swami Vivekananda quote (with automatic fallback)
- `POST /api/reminder` — Focus reminder (with automatic fallback)

## Deploy on Render

1. Create a new **Web Service** on Render and connect your GitHub repository.
2. Set **Root Directory** to `backend`.
3. Set **Runtime** to `Node`.
4. Set **Build Command** to `npm install`.
5. Set **Start Command** to `npm start`.
6. Set **Health Check Path** to `/api/health`.
7. Add these **Environment Variables**:
   - `GEMINI_API_KEY` — Your Gemini API key
   - `CORS_ORIGINS` — Your Vercel URL (e.g. `https://your-app.vercel.app`, comma-separated if multiple)
8. Deploy and copy your Render URL (e.g. `https://safar-api.onrender.com`).

## Connect Frontend on Vercel

In your Vercel project settings, add the environment variable:

- `VITE_API_BASE_URL` = `https://safar-api.onrender.com` (no trailing slash)

Then redeploy on Vercel.
