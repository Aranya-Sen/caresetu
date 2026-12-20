# Frontend Application

**Location**: `../../frontend/src/`

UI components, pages, and client-side logic.

## Structure

```
app/
├── components/      # Reusable UI components
│   ├── Layout.tsx   # App shell with navigation
│   ├── ui.tsx       # Base components (Button, Card, etc.)
│   └── CareSetuLogo.tsx
├── pages/           # Route pages
│   ├── LandingLoginPage.tsx
│   ├── DashboardPage.tsx
│   ├── VisitCapturePage.tsx  # CareScan feature
│   ├── BriefingPage.tsx      # CareBrief feature
│   ├── SafetyShieldPage.tsx  # CareShield feature
│   ├── PassportPage.tsx      # CarePassport feature
│   └── ...
├── context/         # React Context providers
│   ├── AuthContext.tsx
│   ├── ThemeContext.tsx
│   └── ToastContext.tsx
├── lib/
│   ├── api.ts       # Backend API client
│   └── utils.ts     # Helper functions
└── App.tsx          # Root component with routing
```

## Key Features

### CareScan
Upload prescription/lab report images → Gemini OCR → Structured data extraction

### CareBrief
AI-powered clinical summary from Geniffy memory across all visits

### CareShield
Drug interaction checker + allergy warnings before prescribing

### CarePassport
Generate shareable QR code with read-only patient summary
