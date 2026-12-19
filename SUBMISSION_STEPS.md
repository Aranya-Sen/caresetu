# Buildathon 2026 Submission Steps

## ✅ Completed (Pre-Deployment)

1. ✅ Project code is complete and tested
2. ✅ README.md updated with Buildathon template
3. ✅ `.env.example` files created (no secrets committed)
4. ✅ All Geniffy integration properly documented
5. ✅ TypeScript compilation passes
6. ✅ Demo patients seeded and tested locally

---

## 📋 TODO Before Submission Deadline (Dec 19)

### 1. Create Presentation Materials (High Priority)

#### A. Download Buildathon Templates
1. Go to: https://www.buildathon.studio1hq.com/brand-kit
2. Download "Presentation template" (PPTX)
3. Fill in the 7 slides with your project info
4. Export as PDF and save to `docs/slides.pdf`

**What to include in slides:**
- Slide 1: Project title "CareSetu" + team names
- Slide 2: Problem (hospital fragmentation)
- Slide 3: Solution overview (CareScan, CareVoice, CareBrief, CareShield)
- Slide 4: How Geniffy is used (save → return → retrieve → continue)
- Slide 5: Demo screenshots
- Slide 6: Impact (30 seconds vs 15 minutes, zero missed allergies)
- Slide 7: Tech stack + thank you

#### B. Create Architecture Diagram
1. Create a visual diagram showing:
   - React Frontend ↔ Express Backend ↔ Supabase + Geniffy + Gemini
   - User flows (patient captures → Geniffy stores → doctor retrieves)
2. Save as `docs/architecture.png`
3. Can use:
   - Excalidraw (excalidraw.com)
   - Draw.io (app.diagrams.net)
   - Figma
   - Or just screenshot the mermaid diagram from README

#### C. Record 3-Minute Demo Video
**Script outline:**
1. (0:00-0:30) Problem: Show paper prescription confusion
2. (0:30-1:00) Solution intro: "Meet CareSetu"
3. (1:00-1:45) Demo flow:
   - Patient DEMO-AARAV-01 logs in
   - Captures SSKM visit with Penicillin allergy
   - Shows Geniffy storing this
4. (1:45-2:30) Cross-hospital handoff:
   - Different hospital doctor opens CareBrief
   - Sees Geniffy-powered 30-second summary
   - CareShield alerts on Amoxicillin (Penicillin class)
5. (2:30-3:00) Impact: "30 seconds instead of 15 minutes, zero missed allergies"

**Where to record:**
- Loom (loom.com) - easiest, free for 5 min
- OBS Studio (obsproject.com) - free, more control
- Screen recording built into Windows/Mac

**Upload to:**
- YouTube (unlisted)
- Loom
- Google Drive (make sure link is public)

---

### 2. Deploy the Application

Follow the detailed steps in `DEPLOYMENT.md`. Quick version:

#### Backend (Railway)
1. Connect GitHub repo to Railway
2. Set working directory: `backend/`
3. Add all 11 environment variables
4. Deploy
5. Note the URL (e.g., `https://caresetu-production.up.railway.app`)

#### Frontend (Vercel)
1. Connect GitHub repo to Vercel
2. Set root directory: `frontend/`
3. Add `VITE_API_URL=<backend-url>`
4. Deploy
5. Note the URL (e.g., `https://caresetu.vercel.app`)

#### Update Backend CORS
Go back to Railway, update:
- `CORS_ORIGIN=<frontend-url>`
- `GOOGLE_REDIRECT_URI=<backend-url>/api/auth/google/callback`

---

### 3. Update README with Live Links

Once deployed, edit `README.md` section:

```markdown
## Demo

| | |
| --- | --- |
| Video (3 minutes) | 🎥 [Watch demo](YOUR_VIDEO_LINK_HERE) |
| Live app | 🚀 [Try CareSetu](YOUR_VERCEL_URL_HERE) |
| Slides (PDF) | [docs/slides.pdf](docs/slides.pdf) |
```

Also update the Team section with real names:

```markdown
## Team

| Name | Role | GitHub |
| --- | --- | --- |
| Your Name | Full-stack + Geniffy | [@yourname](https://github.com/yourname) |
| Friend's Name | Backend + Database | [@friendname](https://github.com/friendname) |
```

---

### 4. Final Verification

Test the deployed app end-to-end:
1. ✅ Open live URL
2. ✅ Login with DEMO-AARAV-01 / 1234
3. ✅ Create a visit with Penicillin allergy
4. ✅ Check CareBrief shows Geniffy memory
5. ✅ Test CareShield alerts on Amoxicillin
6. ✅ Create and scan a CarePassport QR

---

### 5. Submit to Buildathon

1. Go to: https://www.buildathon.studio1hq.com
2. Find your problem statement (PS-01)
3. Submit your project with:
   - GitHub repo URL
   - Live app URL
   - 3-minute video link
   - Slides PDF link

---

### 6. Developer Feedback Form

Fill out the Geniffy developer feedback form (link should be in Buildathon docs or Discord)

---

## Checklist Summary

**Before submission deadline:**
- [ ] Presentation slides.pdf created and saved to docs/
- [ ] Architecture diagram saved to docs/architecture.png
- [ ] 3-minute demo video recorded and uploaded
- [ ] Backend deployed to Railway (or Render/Fly.io)
- [ ] Frontend deployed to Vercel (or Netlify)
- [ ] README updated with live URLs and video link
- [ ] Team section updated with real names
- [ ] Live app tested end-to-end
- [ ] Project submitted on Buildathon website
- [ ] Developer feedback form submitted

---

## Time Estimate

- Slides: 1-2 hours
- Architecture diagram: 30 minutes
- Video recording: 1-2 hours (with script prep + retakes)
- Deployment: 1 hour
- Testing + fixes: 1 hour
- **Total: ~5-6 hours**

Start with deployment first (so you have a working live URL for the video), then do slides + video.

---

## Questions?

Check these resources:
- Full deployment guide: `DEPLOYMENT.md`
- Buildathon brand kit: https://www.buildathon.studio1hq.com/brand-kit
- README template: Already done! ✅
- Discord: Buildathon 2026 server for help

**Good luck! 🚀**
