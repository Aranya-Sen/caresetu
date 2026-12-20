# Source Code Organization

This directory organizes CareSetu's codebase according to the Buildathon template structure.

## Directory Structure

```
src/
├── memory/          # Geniffy integration - persistent memory service
├── app/             # Frontend UI - React components, pages, context
└── server/          # Backend API - routes, services, middleware
```

## Actual Code Locations

The source code is organized in separate directories for better deployment:

- **Frontend**: `../frontend/src/` - React 19 application
- **Backend**: `../backend/src/` - Node.js/Express API

This `src/` directory provides the logical structure for documentation purposes while keeping deployment configurations separate.

## Key Components

### memory/ - Geniffy Integration
- Location: `../backend/src/services/memory.ts`
- Handles: Patient context sync, clinical briefings, persistent memory
- API: Geniffy SDK for memory operations

### app/ - Frontend UI
- Location: `../frontend/src/`
- Components: Dashboard, CareScan, CareBrief, CareShield, CarePassport
- Tech: React 19, Vite, TailwindCSS, React Router

### server/ - Backend API
- Location: `../backend/src/`
- Routes: Auth, Visits, Medications, Privacy, Extraction
- Services: Google Auth, Clinical Extraction, Safety Shield, Sync
