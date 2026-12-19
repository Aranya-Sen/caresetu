# ⚠️ URGENT: Update CORS for Production Domain

## Your Production URLs

**Frontend (NEW):** https://caresetu-cyan.vercel.app  
**Backend:** https://caresetu-je19.onrender.com

---

## Update Backend CORS Now (2 minutes)

### Instructions:

1. **Go to Render Dashboard:** https://dashboard.render.com

2. **Select:** Your `caresetu` backend service

3. **Click:** Environment tab (left sidebar)

4. **Update CORS_ORIGIN:**
   
   **OLD VALUE (delete this):**
   ```
   https://caresetu-nnq3w9l7x-aranya-sens-projects.vercel.app
   ```
   
   **NEW VALUE (use this):**
   ```
   https://caresetu-cyan.vercel.app
   ```

5. **Verify GOOGLE_REDIRECT_URI is still:**
   ```
   https://caresetu-je19.onrender.com/api/auth/google/callback
   ```

6. **Click:** "Save Changes" (top right)

7. **Wait:** ~2 minutes for automatic redeploy

---

## Test Your App

### 1. Open Production URL
👉 **https://caresetu-cyan.vercel.app**

### 2. Login
- Patient ID: `DEMO-AARAV-01`
- PIN: `1234`

### 3. Test Features
- [ ] Dashboard loads
- [ ] Create new visit
- [ ] CareBrief shows Geniffy summary
- [ ] CareShield checks interactions
- [ ] CarePassport generates QR

### 4. Share with Friends
Your friends can now access: **https://caresetu-cyan.vercel.app** ✅

---

## Browser Console Check

Press **F12** → **Console** tab

✅ **Good:** No errors, requests succeed  
❌ **Bad:** CORS errors → Verify CORS_ORIGIN matches exactly

---

## Final URLs for Buildathon Submission

**GitHub Repository:**
```
https://github.com/Aranya-Sen/caresetu
```

**Live Application:**
```
https://caresetu-cyan.vercel.app
```

**Backend API:**
```
https://caresetu-je19.onrender.com
```

---

## Update README.md

After CORS is working, update your README:

```markdown
## Demo

| | |
| --- | --- |
| Video (3 minutes) | 🎥 [Watch demo](YOUR_YOUTUBE_LINK) |
| Live app | 🚀 [Try CareSetu](https://caresetu-cyan.vercel.app) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) |
```

---

**Status:** ✅ Public production domain obtained  
**Next:** Update CORS_ORIGIN on Render to `https://caresetu-cyan.vercel.app`  
**Then:** Test & prepare submission materials
