# Geniffy Memory Integration

**Location**: `../../backend/src/services/memory.ts`

This is the only code that talks to Geniffy's persistent memory API.

## What It Does

- **Patient Context Sync**: Automatically syncs patient data to Geniffy memory
- **Clinical Briefings**: Generates AI-powered clinical summaries
- **Cross-Hospital Continuity**: Retrieves patient context across hospitals
- **Privacy-Aware**: Respects patient privacy settings for memory sync

## Key Functions

```typescript
// Sync patient data to Geniffy
export async function syncToMemory(patientId: string, data: any): Promise<void>

// Get clinical briefing from Geniffy
export async function getClinicalBrief(patientId: string): Promise<string>

// Search patient memory
export async function searchMemory(patientId: string, query: string): Promise<any>
```

## API Integration

Uses Geniffy SDK (`@geniffy/sdk`) to interact with persistent memory service.

**Environment Variable**: `GENIFFY_API_KEY`
