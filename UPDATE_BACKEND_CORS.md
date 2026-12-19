# ⚠️ URGENT: Update Backend CORS on Render

## Your Deployment URLs

**Frontend (Vercel):** https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app  
**Backend (Render):** https://caresetu-je19.onrender.com

---

## Step 1: Update CORS_ORIGIN on Render

### Instructions:
1. **Go to:** https://dashboard.render.com
2. **Select your backend service:** `caresetu`
3. **Click:** Environment tab (left sidebar)
4. **Find or Add:** `CORS_ORIGIN` environment variable
5. **Set value to:**
   ```
   https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app
   ```
   ⚠️ **IMPORTANT:** Copy the URL exactly - no trailing slash, no extra spaces

6. **Also verify/update:** `GOOGLE_REDIRECT_URI`
   ```
   https://caresetu-je19.onrender.com/api/auth/google/callback
   ```

7. **Click:** "Save Changes" button at the top
8. **Wait:** Render will automatically redeploy (~2 minutes)

---

## Step 2: Test Your Deployed App

### Open your app:
👉 https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app

### Test checklist:
1. ✅ Homepage loads correctly
2. ✅ Click "Sign In" button
3. ✅ Enter: `DEMO-AARAV-01` / PIN: `1234`
4. ✅ Dashboard shows patient info
5. ✅ Click "New Visit" → Create a test visit (should save to backend)
6. ✅ Go to "CareBrief" → Should show Geniffy-powered summary
7. ✅ Go to "CareShield" → Should check for drug interactions
8. ✅ Go to "CarePassport" → Generate QR code

### If you see CORS errors:
**Open browser DevTools (F12) → Console tab**

If you see errors like:
```
Access to fetch at 'https://caresetu-je19.onrender.com/api/...' 
from origin 'https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app' 
has been blocked by CORS policy
```

**Solution:**
- Double-check the `CORS_ORIGIN` value on Render matches your Vercel URL exactly
- Make sure there's no trailing `/` at the end
- Wait for Render to finish redeploying after you save changes

---

## Step 3: Get Your Production Domain (Optional)

Vercel gives you a preview URL (`nnq3w9l7x-aranya-sens-projects`), but you can get a cleaner production URL:

### Option A: Use Vercel Production Domain
1. Go to Vercel dashboard → Your project → Domains tab
2. You should see a production domain like: `https://caresetu-aranya-sens-projects.vercel.app`
3. If you want to use that instead, update `CORS_ORIGIN` on Render to that URL

### Option B: Add Custom Domain
1. Go to Vercel → Domains → Add Domain
2. Enter: `caresetu.yourdomain.com` (if you have one)
3. Update `CORS_ORIGIN` on Render to your custom domain

---

## Expected Backend Logs (After CORS Update)

After updating CORS and testing, check Render logs:
```
CareSetu backend listening on port 5000
POST /api/auth/login 200 - 145ms
GET /api/visits 200 - 23ms
POST /api/memory/sync 200 - 456ms
```

✅ 200 status codes = Success  
❌ 403/CORS errors = Check CORS_ORIGIN setting

---

## Environment Variables Summary

### Backend (Render) - Verify These:
```
CORS_ORIGIN=https://caresetu-cyan.vercel.app
GOOGLE_REDIRECT_URI=https://caresetu-je19.onrender.com/api/auth/google/callback
GENIFFY_API_KEY=<your_geniffy_api_key>
DATABASE_URL=<your_supabase_database_url>
JWT_SECRET=<your_jwt_secret>
PORT=5000
SUPABASE_CA_CERT_PATH=certs/prod-ca-2021.crt
GOOGLE_CLIENT_ID=<your_google_client_id>
GOOGLE_CLIENT_SECRET=<your_google_client_secret>
GEMINI_API_KEY=<your_gemini_api_key>
GEMINI_MODEL=gemini-3.5-flash-lite
```

### Frontend (Vercel) - Already Set:
```
VITE_API_URL=https://caresetu-je19.onrender.com
```

---

## Quick Test Command

After updating CORS, test the backend connection:

```bash
curl -X POST https://caresetu-je19.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -H "Origin: https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app" \
  -d '{"patientId":"DEMO-AARAV-01","pin":"1234"}'
```

Expected response: `{"token":"...","patient":{...}}`

---

## Troubleshooting

### "Network Error" or "Failed to fetch"
**Cause:** Backend might be sleeping (Render free tier)  
**Solution:** Wait 30 seconds for backend to wake up on first request

### CORS error persists after updating
**Cause:** Browser cached the old response  
**Solution:** 
- Hard refresh: `Ctrl+Shift+R` (Windows) or `Cmd+Shift+R` (Mac)
- Clear browser cache
- Try incognito/private window

### Login fails with 401
**Cause:** Database connection issue or wrong credentials  
**Solution:**
- Check Render logs for database errors
- Verify `DATABASE_URL` is correct
- Test with demo credentials: `DEMO-AARAV-01` / `1234`

### Geniffy sync doesn't work
**Cause:** API key issue  
**Solution:**
- Check `GENIFFY_API_KEY` on Render
- Visit Geniffy dashboard to verify quota
- Check Render logs for `MemoryServiceError`

---

**Current Status:**
- ✅ Frontend deployed: https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app
- ✅ Backend deployed: https://caresetu-je19.onrender.com
- ⏳ **Next:** Update CORS_ORIGIN on Render (5 minutes)
- 🎯 **Then:** Test all features and prepare Buildathon submission materials
