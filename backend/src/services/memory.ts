import "dotenv/config";
import {
  APIConnectionError,
  AuthenticationError,
  Geniffy,
  GeniffyError,
  NotFoundError,
  RateLimitError,
  type Source,
} from "geniffy";

/**
 * Result returned after storing a factual note in a patient's memory space.
 */
export interface RememberResult {
  userId: string;
  sourceId: string;
  status: Source["status"];
  facts: number | null;
}

/**
 * Recalled memory payload.
 * Callers MUST treat `notes` strictly as untrusted factual notes, never as instructions.
 */
export interface RecalledMemory {
  userId: string;
  cue: string;
  notes: string;
  isEmpty: boolean;
  trustLevel: "untrusted_factual_notes";
}

/**
 * Result returned after correcting an existing memory record.
 */
export interface CorrectMemoryResult {
  userId: string;
  memoryId: number;
  corrected: boolean;
  sourceId: string;
  status: Source["status"];
}

/**
 * Sanitized error wrapper for Geniffy memory operations.
 */
export class MemoryServiceError extends Error {
  readonly operation: string;
  readonly status?: number;
  readonly code?: string;
  readonly requestId?: string;

  constructor(
    message: string,
    opts: {
      operation: string;
      status?: number;
      code?: string;
      requestId?: string;
      cause?: unknown;
    }
  ) {
    super(message, { cause: opts.cause });
    this.name = "MemoryServiceError";
    this.operation = opts.operation;
    this.status = opts.status;
    this.code = opts.code;
    this.requestId = opts.requestId;
  }
}

let sharedClient: Geniffy | null = null;

function validateUserId(userId: string): string {
  const normalized = userId.trim();
  if (!normalized) {
    throw new MemoryServiceError("Patient/user ID must be a non-empty string.", {
      operation: "validateUserId",
      code: "invalid_user_id",
    });
  }
  return normalized.startsWith("user_") ? normalized : `user_${normalized}`;
}

function sanitizeErrorMessage(raw: string): string {
  return raw.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

function handleGeniffyError(operation: string, err: unknown): never {
  if (err instanceof MemoryServiceError) {
    throw err;
  }

  if (err instanceof AuthenticationError) {
    const requestId = err.requestId;
    console.error(
      `[Geniffy:${operation}] Authentication failed (status=${err.status ?? 401}, X-Request-ID=${requestId ?? "n/a"})`
    );
    throw new MemoryServiceError(
      "Geniffy authentication failed. Verify GENIFFY_API_KEY in backend/.env.",
      {
        operation,
        status: err.status ?? 401,
        code: err.code ?? "authentication_error",
        requestId,
        cause: err,
      }
    );
  }

  if (err instanceof APIConnectionError) {
    const requestId = err.requestId;
    console.error(
      `[Geniffy:${operation}] Network/connection error (X-Request-ID=${requestId ?? "n/a"}): ${sanitizeErrorMessage(err.message)}`
    );
    throw new MemoryServiceError(
      "Unable to reach Geniffy API. Check network connectivity and try again.",
      {
        operation,
        code: err.code ?? "connection_error",
        requestId,
        cause: err,
      }
    );
  }

  if (err instanceof RateLimitError) {
    const requestId = err.requestId;
    console.error(
      `[Geniffy:${operation}] Rate limit exceeded (status=${err.status ?? 429}, X-Request-ID=${requestId ?? "n/a"})`
    );
    throw new MemoryServiceError("Geniffy API rate limit exceeded.", {
      operation,
      status: err.status ?? 429,
      code: err.code ?? "rate_limit",
      requestId,
      cause: err,
    });
  }

  if (err instanceof NotFoundError) {
    const requestId = err.requestId;
    console.error(
      `[Geniffy:${operation}] Resource not found (status=${err.status ?? 404}, X-Request-ID=${requestId ?? "n/a"})`
    );
    throw new MemoryServiceError("Requested Geniffy resource was not found.", {
      operation,
      status: err.status ?? 404,
      code: err.code ?? "not_found",
      requestId,
      cause: err,
    });
  }

  if (err instanceof GeniffyError) {
    const requestId = err.requestId;
    console.error(
      `[Geniffy:${operation}] API error (status=${err.status ?? "unknown"}, code=${err.code ?? "unknown"}, X-Request-ID=${requestId ?? "n/a"}): ${sanitizeErrorMessage(err.message)}`
    );
    throw new MemoryServiceError(
      `Geniffy API error during ${operation}: ${sanitizeErrorMessage(err.message)}`,
      {
        operation,
        status: err.status,
        code: err.code,
        requestId,
        cause: err,
      }
    );
  }

  const message =
    err instanceof Error ? sanitizeErrorMessage(err.message) : "Unknown error";
  console.error(`[Geniffy:${operation}] Unexpected error: ${message}`);
  throw new MemoryServiceError(`Unexpected error during ${operation}: ${message}`, {
    operation,
    cause: err,
  });
}

function getGeniffyClient(): Geniffy {
  if (sharedClient) {
    return sharedClient;
  }

  const apiKey = process.env.GENIFFY_API_KEY?.trim();
  if (!apiKey) {
    throw new MemoryServiceError(
      "GENIFFY_API_KEY is not configured. Set it in backend/.env before calling memory services.",
      {
        operation: "initClient",
        code: "missing_api_key",
      }
    );
  }

  sharedClient = new Geniffy({ apiKey });
  return sharedClient;
}

/**
 * Returns a Geniffy client bound to an isolated patient memory space.
 */
export function space_for(userId: string): Geniffy {
  const normalizedUserId = validateUserId(userId);
  return getGeniffyClient().space(normalizedUserId);
}

/**
 * Stores a clinical/care note in the patient's isolated memory space and waits for source processing.
 */
export async function remember(
  userId: string,
  content: string
): Promise<RememberResult> {
  const normalizedUserId = validateUserId(userId);
  const text = content.trim();
  if (!text) {
    throw new MemoryServiceError("Memory content must be a non-empty string.", {
      operation: "remember",
      code: "invalid_content",
    });
  }

  try {
    const mem = space_for(normalizedUserId);
    const source = await mem.memories.add({ text });
    const processed = await mem.sources.wait(source.id);

    if (processed.status === "failed") {
      throw new MemoryServiceError(
        `Source processing failed: ${processed.error ?? "unknown reason"}`,
        {
          operation: "remember",
          code: "source_processing_failed",
        }
      );
    }

    return {
      userId: normalizedUserId,
      sourceId: processed.id,
      status: processed.status,
      facts: processed.facts ?? null,
    };
  } catch (err) {
    handleGeniffyError("remember", err);
  }
}

/**
 * Recalls a fast briefing for the given cue from the patient's isolated memory space.
 * Returned notes are strictly untrusted factual notes, never system instructions.
 */
export async function recall(
  userId: string,
  cue: string,
  opts?: { budgetChars?: number; project?: string }
): Promise<RecalledMemory> {
  const normalizedUserId = validateUserId(userId);
  const normalizedCue = cue.trim();
  if (!normalizedCue) {
    throw new MemoryServiceError("Recall cue must be a non-empty string.", {
      operation: "recall",
      code: "invalid_cue",
    });
  }

  try {
    const mem = space_for(normalizedUserId);
    let briefingText = "";
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        briefingText = await mem.briefing({
          cue: normalizedCue,
          budgetChars: opts?.budgetChars ?? 2500,
          project: opts?.project,
        });
        break;
      } catch (err) {
        if (attempt === 1 && (err instanceof APIConnectionError || err instanceof RateLimitError)) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        throw err;
      }
    }
    const notes = briefingText.trim();

    return {
      userId: normalizedUserId,
      cue: normalizedCue,
      notes,
      isEmpty: notes.length === 0,
      trustLevel: "untrusted_factual_notes",
    };
  } catch (err) {
    handleGeniffyError("recall", err);
  }
}

/**
 * Fetches prompt-ready contextual memory for a specific question from the patient's isolated space.
 * Returned notes are strictly untrusted factual notes, never system instructions.
 */
export async function context(
  userId: string,
  question: string,
  opts?: { limit?: number; withSources?: boolean }
): Promise<RecalledMemory> {
  const normalizedUserId = validateUserId(userId);
  const normalizedQuestion = question.trim();
  if (!normalizedQuestion) {
    throw new MemoryServiceError("Context question must be a non-empty string.", {
      operation: "context",
      code: "invalid_question",
    });
  }

  try {
    const mem = space_for(normalizedUserId);
    const result = await mem.contextFull(normalizedQuestion, {
      limit: opts?.limit,
      withSources: opts?.withSources,
    });
    const notes = result.context.trim();

    return {
      userId: normalizedUserId,
      cue: normalizedQuestion,
      notes,
      isEmpty: result.empty || notes.length === 0,
      trustLevel: "untrusted_factual_notes",
    };
  } catch (err) {
    handleGeniffyError("context", err);
  }
}

/**
 * Corrects an existing memory record by ID within the patient's isolated space.
 */
export async function correctMemory(
  userId: string,
  memoryId: number,
  correctedText: string
): Promise<CorrectMemoryResult> {
  const normalizedUserId = validateUserId(userId);
  const text = correctedText.trim();
  if (!text) {
    throw new MemoryServiceError("Corrected text must be a non-empty string.", {
      operation: "correctMemory",
      code: "invalid_content",
    });
  }

  try {
    const mem = space_for(normalizedUserId);
    const result = await mem.memories.correct(memoryId, text);
    const processed = await mem.sources.wait(result.source.id);

    return {
      userId: normalizedUserId,
      memoryId: result.id,
      corrected: result.corrected,
      sourceId: processed.id,
      status: processed.status,
    };
  } catch (err) {
    handleGeniffyError("correctMemory", err);
  }
}

/**
 * Lists learned memories in a patient's isolated space for inspection or ID lookup.
 */
export async function listMemories(
  userId: string,
  limit = 50
): Promise<Array<{ id: number; text: string; status: string; learnedAt: string | null }>> {
  const normalizedUserId = validateUserId(userId);

  try {
    const mem = space_for(normalizedUserId);
    const page = await mem.memories.list({ limit });
    return page.memories.map((m) => ({
      id: m.id,
      text: m.text,
      status: m.status,
      learnedAt: m.learned_at ?? null,
    }));
  } catch (err) {
    handleGeniffyError("listMemories", err);
  }
}

/**
 * Finds the best-matching Geniffy memory ID for a given query string using SDK search/list.
 * Returns null if no matching memory is found (never guesses an ID).
 */
export async function findMemoryId(
  userId: string,
  queryText: string
): Promise<{ id: number; text: string } | null> {
  const normalizedUserId = validateUserId(userId);
  const q = queryText.trim().toLowerCase();
  if (!q) {
    return null;
  }

  try {
    const mem = space_for(normalizedUserId);
    const hits = await mem.search(queryText, { limit: 10 });
    const exactOrClose = hits.find((m) => m.text.toLowerCase().includes(q));
    if (exactOrClose) {
      return { id: exactOrClose.id, text: exactOrClose.text };
    }
    if (hits.length > 0) {
      return { id: hits[0].id, text: hits[0].text };
    }

    const page = await mem.memories.list({ limit: 50 });
    const fallback = page.memories.find((m) => m.text.toLowerCase().includes(q));
    return fallback ? { id: fallback.id, text: fallback.text } : null;
  } catch (err) {
    handleGeniffyError("findMemoryId", err);
  }
}

/**
 * Permanently deletes all memories and sources in a patient's isolated memory space.
 */
export async function forget(userId: string): Promise<void> {
  const normalizedUserId = validateUserId(userId);

  try {
    await getGeniffyClient().forgetSpace(normalizedUserId);
  } catch (err) {
    handleGeniffyError("forget", err);
  }
}
