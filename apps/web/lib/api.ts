import { createMockClient, type ApiClient } from "@docmem/api-client";

/** Single client instance. Swap for createHttpClient once the API is up. */
export const api: ApiClient = createMockClient();
