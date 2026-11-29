"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * False during the server render and while React hydrates, true afterwards.
 * React uses the server snapshot during hydration, so anything gated on this
 * renders identically on server and client, then updates in a second pass.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
