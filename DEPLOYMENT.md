# CareSetu Deployment Guide

This guide walks through deploying CareSetu for the Buildathon 2026 submission.

## Pre-deployment Checklist

### ✅ Already Done
- [x] Project structure follows Buildathon format
- [x] README.md updated with Buildathon template
- [x] `.env.example` files created (backend & frontend)
- [x] `.gitignore` includes `.env` files
- [x] Geniffy integration in `backend/src/services/memory.ts`
- [x] All TypeScript compilation passes (`npm run typecheck`)
- [x] Demo patients seeded (DEMO-AARAV-01, DEMO-MEERA-02)

### 📋 Before Deployment
- [ ] Record 3-minute demo video
- [ ] Fill in Buildathon presentation template (slides.pdf)
- [ ] Create architecture diagram (architecture.png)
- [ ] Add team member names and GitHub links to README
- [ ] Get deployment URLs (see below)
- [ ] Submit developer feedback form

---

## Deployment Steps

### 1. Backend Deployment (Railway / Render / Fly.io)

#### Option A: Railway (Recommended)
1. Go to [railway.app](https://railway.app)
2. Click "Start a New Project" → "Deploy from GitHub repo"
3. Select your `caresetu` repository
4. Railway will auto-detect the backend/ folder
5. Add environment variables in Railway dashboard (copy values from your `backend/.env` file):
   ```
   GENIFFY_API_KEY=<your_geniffy_api_key>
   PORT=5000
   DATABASE_URL=<your_supabase_database_url>
   SUPABASE_CA_CERT_PATH=certs/prod-ca-2021.crt
   GOOGLE_CLIENT_ID=<your_google_client_id>
   GOOGLE_CLIENT_SECRET=<your_google_client_secret>
   GEMINI_API_KEY=<your_gemini_api_key>
   GEMINI_MODEL=gemini-3.5-flash-lite
   JWT_SECRET=<your_jwt_secret>
   ```
6. **IMPORTANT:** Once deployed, Railway will give you a URL like `https://caresetu-production.up.railway.app`
7. Update two environment variables:
   ```
   CORS_ORIGIN=https://your-frontend-url.vercel.app  (get this from step 2)
   GOOGLE_REDIRECT_URI=https://caresetu-production.up.railway.app/api/auth/google/callback
   ```
8. Set working directory to `backend/` in Railway settings
9. Build command: `npm install && npm run build`
10. Start command: `npm start`

#### Option B: Render
1. Go to [render.com](https://render.com)
2. New → Web Service → Connect your GitHub repo
3. Set Root Directory: `backend`
4. Build Command: `npm install && npm run build`
5. Start Command: `npm start`
6. Add all environment variables from above
7. Update `CORS_ORIGIN` and `GOOGLE_REDIRECT_URI` after getting URLs

### 2. Frontend Deployment (Vercel / Netlify)

#### Option A: Vercel (Recommended)
1. Go to [vercel.com](https://vercel.com)
2. Click "Add New Project" → Import your GitHub repo
3. Set Root Directory: `frontend`
4. Framework Preset: Vite
5. Build Command: `npm run build`
6. Output Directory: `dist`
7. Add environment variable:
   ```
   VITE_API_URL=https://caresetu-production.up.railway.app  (from step 1)
   ```
8. Deploy
9. Vercel will give you a URL like `https://caresetu.vercel.app`
10. **Go back to Railway** and update `CORS_ORIGIN` to this URL

#### Option B: Netlify
1. Go to [netlify.com](https://netlify.com)
2. Add new site → Import from Git → Select your repo
3. Base directory: `frontend`
4. Build command: `npm run build`
5. Publish directory: `frontend/dist`
6. Add environment variable: `VITE_API_URL=<your-backend-url>`
7. Deploy
8. Update `CORS_ORIGIN` in backend with this URL

### 3. Google OAuth Configuration (Optional but Recommended)

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Navigate to "APIs & Services" → "Credentials"
3. Click your OAuth 2.0 Client ID
4. Under "Authorized redirect URIs", add:
   ```
   https://caresetu-production.up.railway.app/api/auth/google/callback
   ```
5. Save

### 4. Final Verification

Test the deployed app:
1. Open your Vercel frontend URL
2. Login with `DEMO-AARAV-01` / PIN `1234`
3. Navigate to "New Visit" and create a test visit
4. Go to "CareBrief" - should see Geniffy-powered summary
5. Try "CareShield" - should see allergy/test checks
6. Create a CarePassport QR and test it

---

## Environment Variable Summary

### Backend (11 variables)
| Variable | Required? | Example | Where to get |
|---|---|---|---|
| `GENIFFY_API_KEY` | ✅ Yes | `gnf_live_...` | [geniffy.com](https://geniffy.com) dashboard |
| `DATABASE_URL` | ✅ Yes | `postgresql://...` | Supabase dashboard → Settings → Database |
| `JWT_SECRET` | ✅ Yes | 32+ random chars | Generate: `openssl rand -base64 32` |
| `PORT` | ✅ Yes | `5000` | Usually auto-set by platform |
| `SUPABASE_CA_CERT_PATH` | ✅ Yes | `certs/prod-ca-2021.crt` | Already in repo |
| `CORS_ORIGIN` | ✅ Yes | `https://caresetu.vercel.app` | Your frontend URL |
| `GOOGLE_REDIRECT_URI` | ✅ Yes | `https://.../api/auth/google/callback` | Your backend URL + path |
| `GOOGLE_CLIENT_ID` | Optional | `225789938479-...apps.googleusercontent.com` | Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Optional | `GOCSPX-...` | Google Cloud Console |
| `GEMINI_API_KEY` | Optional | `AQ.Ab8...` | [aistudio.google.com](https://aistudio.google.com) |
| `GEMINI_MODEL` | Optional | `gemini-3.5-flash-lite` | Fixed value |

### Frontend (1 variable)
| Variable | Required? | Example | Where to get |
|---|---|---|---|
| `VITE_API_URL` | ✅ Yes | `https://caresetu-production.up.railway.app` | Your backend URL |

---

## Post-Deployment: Update README

Once deployed, update these sections in `README.md`:

```markdown
## Demo

| | |
| --- | --- |
| Video (3 minutes) | 🎥 [Watch demo](https://youtube.com/watch?v=YOUR_VIDEO_ID) |
| Live app | 🚀 [Try CareSetu](https://caresetu.vercel.app) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) |
```

---

## Troubleshooting

### Backend won't start
- Check Railway logs for missing environment variables
- Verify `DATABASE_URL` is correct (test with `psql <url>`)
- Ensure `certs/prod-ca-2021.crt` file is in the backend/ directory

### Frontend can't connect to backend
- Check browser console for CORS errors
- Verify `VITE_API_URL` points to your deployed backend
- Verify backend `CORS_ORIGIN` matches your frontend URL exactly

### Google OAuth fails
- Error: `redirect_uri_mismatch` → Check Google Console has the exact redirect URI
- Error: `invalid_client` → Verify `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`

### CareScan/CareVoice doesn't work
- Check if `GEMINI_API_KEY` is set
- Verify key starts with `AQ.Ab` (new format) or `AIza` (old format)
- These features are optional - manual entry always works

### Geniffy sync fails
- Check `GENIFFY_API_KEY` is correct
- Visit Geniffy dashboard to verify API quota
- Check backend logs for `MemoryServiceError` details

---

## Security Notes

✅ **Do's:**
- Keep all API keys in environment variables only
- Never commit `.env` files to git
- Use strong `JWT_SECRET` (32+ characters)
- Enable Google OAuth for production (more secure than PINs)

❌ **Don'ts:**
- Don't hardcode API keys in source code
- Don't use the same `JWT_SECRET` as this demo (generate your own)
- Don't disable `CORS_ORIGIN` validation
- Don't skip the Supabase TLS certificate verification

---

## Support

For Buildathon-specific questions:
- Discord: [Buildathon 2026 server](link)
- Email: support@buildathon.studio1hq.com

For technical issues:
- Geniffy: [docs.geniffy.com](https://docs.geniffy.com)
- Supabase: [supabase.com/docs](https://supabase.com/docs)
