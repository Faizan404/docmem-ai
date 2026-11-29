"use client";

import type { Doctor } from "@docmem/shared-types";
import { useCallback } from "react";
import { useLogoutMutation } from "@/store/api";
import { selectAuthReady, selectDoctor } from "@/store/auth-slice";
import { useAppSelector } from "@/store";
import { useHydrated } from "./use-hydrated";

/**
 * Signed-in doctor, read from the Redux auth slice.
 * Reports "not ready" until hydration finishes: the session lives in the
 * browser, and the server render (which can't see it) must match the first
 * client render exactly, even if the session loaded mid-hydration.
 */
export function useSession() {
  const hydrated = useHydrated();
  const storedDoctor = useAppSelector(selectDoctor);
  const storedReady = useAppSelector(selectAuthReady);
  const doctor = hydrated ? storedDoctor : null;
  const ready = hydrated && storedReady;
  const [logoutMutation] = useLogoutMutation();
  const logout = useCallback(async () => {
    await logoutMutation().unwrap();
  }, [logoutMutation]);
  return { doctor, ready, logout };
}

/** Where a signed-in doctor should land. */
export function homeFor(doctor: Doctor | null): string {
  if (!doctor) return "/login";
  if (!doctor.onboardedAt) return "/welcome";
  return "/patients";
}
