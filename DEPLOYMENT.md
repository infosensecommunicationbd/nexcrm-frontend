# NexCRM Frontend — Vercel Deployment

React 18 + Vite + Tailwind. Deployed to **Vercel**. Talks to the Laravel API deployed from the `nexcrm-backend` repo (on Render).

---

## 1. Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project** → import the repo.
3. Framework preset: **Vite** (auto-detected).
4. Build command: `npm run build` (default)
5. Output directory: `dist` (default)
6. **Environment Variables** — add:
   - `VITE_API_URL` = `https://nexcrm-backend.onrender.com` (no trailing `/api`, no trailing slash)
7. Deploy.

[vercel.json](vercel.json) handles SPA routing (all paths fall back to `index.html`) and caches hashed assets for a year.

---

## 2. Wire the two repos together

After both backend (Render) and frontend (Vercel) are live:

**On Render (backend service):**
- `APP_URL` = the Render service URL
- `FRONTEND_URL` = your Vercel URL (used for CORS `allowed_origins`)
- `SANCTUM_STATEFUL_DOMAINS` = Vercel host without `https://` (e.g. `nexcrm.vercel.app`)
- Trigger a redeploy so the new env vars take effect.

**On Vercel (frontend):**
- `VITE_API_URL` = the Render backend URL.
- Redeploy (Vercel rebuilds automatically when env vars change on next deploy).

---

## 3. Local development

```bash
npm install
npm run dev
```

Runs on `http://localhost:3000`. Leave `VITE_API_URL` unset locally — [vite.config.js](vite.config.js) proxies `/api/*` to `http://127.0.0.1:8000` where the Laravel backend runs.

---

## 4. Smoke test after deploy

1. Open your Vercel URL.
2. Sign in (use the credentials you created on the backend).
3. Open the browser devtools → Network tab → confirm requests go to `https://nexcrm-backend.onrender.com/api/...` and succeed without CORS errors.

If you see CORS errors: check that `FRONTEND_URL` on Render matches your Vercel domain exactly (with `https://`, no trailing slash).
