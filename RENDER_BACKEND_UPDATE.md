# ⚠️ URGENT: Update Backend Environment Variables on Render

Your backend is live at: **https://caresetu-je19.onrender.com**

## Required Actions Before Frontend Deployment

### 1. Update CORS_ORIGIN on Render
Go to your Render dashboard → caresetu backend service → Environment tab

**Add this environment variable:**
```
CORS_ORIGIN=https://caresetu.vercel.app
```
(You'll update this again after Vercel gives you the actual frontend URL)

### 2. Update GOOGLE_REDIRECT_URI
**Update this environment variable:**
```
GOOGLE_REDIRECT_URI=https://caresetu-je19.onrender.com/api/auth/google/callback
```

### 3. After adding these, click "Manual Deploy" → "Deploy latest commit"

---

## Next: Deploy Frontend to Vercel

### Quick Deploy Steps:
1. Go to **https://vercel.com/new**
2. Click "Import Git Repository"
3. Find your `caresetu` repo and click "Import"
4. **IMPORTANT Settings:**
   - **Root Directory**: `frontend` (click Edit and select it)
   - **Framework Preset**: Vite (auto-detected)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

5. **Environment Variables** (click "Add" button):
   ```
   VITE_API_URL=https://caresetu-je19.onrender.com
   ```

6. Click **"Deploy"**

7. Wait 2-3 minutes for build to complete

8. Vercel will give you a URL like `https://caresetu-xyz.vercel.app` or `https://caresetu.vercel.app`

### After Vercel Deployment:
1. **Go back to Render dashboard**
2. Update `CORS_ORIGIN` to your actual Vercel URL (e.g., `https://caresetu-xyz.vercel.app`)
3. Click "Manual Deploy" → "Deploy latest commit" to restart with new CORS setting

---

## Expected Vercel Build Output
```
✓ built in 15s
✓ Collecting page data
✓ Generating static pages (5/5)
✓ Finalizing page optimization

Build Completed in /vercel/output [2m 30s]
Deployment Ready
```

---

## Testing Checklist After Both Are Deployed:

- [ ] Open your Vercel URL
- [ ] Sign in with `DEMO-AARAV-01` / PIN `1234`
- [ ] Check Dashboard loads
- [ ] Create a new visit (should save to backend)
- [ ] Go to CareBrief (should show Geniffy-powered summary)
- [ ] Try CareShield (should check for drug interactions)
- [ ] Generate a CarePassport QR code

If CORS errors appear in browser console, double-check the `CORS_ORIGIN` matches your Vercel URL exactly (no trailing slash).

---

## Current Status:
✅ Backend deployed: https://caresetu-je19.onrender.com
⏳ **Next**: Update CORS on Render, then deploy frontend to Vercel
