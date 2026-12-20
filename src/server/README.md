# Backend API Server

**Location**: `../../backend/src/`

API routes, business logic, and external integrations.

## Structure

```
server/
├── routes/              # API endpoints
│   ├── auth.ts          # Login, register, OAuth
│   ├── visits.ts        # Visit CRUD
│   ├── medications.ts   # Medication tracking
│   ├── briefing.ts      # Geniffy-powered summaries
│   ├── extraction.ts    # Document OCR (Gemini)
│   ├── passport.ts      # QR passport generation
│   └── privacy.ts       # Privacy settings
├── services/            # Business logic
│   ├── memory.ts        # Geniffy integration
│   ├── clinicalExtraction.ts  # Gemini OCR
│   ├── googleAuth.ts    # OAuth 2.0 flow
│   ├── safetyShield.ts  # Drug interaction checks
│   └── sync.ts          # Cross-hospital sync
├── middleware/
│   └── auth.ts          # JWT authentication
├── db/
│   ├── postgres.ts      # Database connection
│   ├── seed.ts          # Demo data seeding
│   └── migrations/      # Schema migrations
├── config.ts            # Environment configuration
├── app.ts               # Express app setup
└── index.ts             # Server entry point
```

## Key Services

### Authentication
- PIN/Password login with bcrypt
- Google OAuth 2.0 integration
- JWT token-based sessions

### Clinical Services
- Visit tracking with hospital metadata
- Medication management
- Lab result storage
- Document OCR extraction (Gemini)

### AI Integration
- **Geniffy Memory**: Patient context sync and retrieval
- **Google Gemini**: Document OCR for prescriptions/reports
- **Safety Shield**: Drug interaction and allergy warnings

### Security
- Row-Level Security (RLS) in PostgreSQL
- TLS-encrypted database connections
- CORS protection
- Rate limiting on sensitive endpoints
