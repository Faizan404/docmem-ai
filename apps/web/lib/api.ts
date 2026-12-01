import { createHttpDrafter, createMockClient, type ApiClient } from "@docmem/api-client";

/**
 * Where drafting happens. With NEXT_PUBLIC_API_URL set, transcripts go to the
 * FastAPI service (Groq); without it, the two built-in samples are used so the
 * app still works offline. Accounts, patients and visits stay in localStorage
 * until the API stores them (Milestone 2).
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL;

export const liveDrafting = Boolean(API_URL);

export const api: ApiClient = createMockClient({
  drafter: API_URL ? createHttpDrafter(API_URL) : undefined,
});
