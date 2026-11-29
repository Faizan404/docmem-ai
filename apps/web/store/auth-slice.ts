import type { Doctor } from "@docmem/shared-types";
import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import { docmemApi } from "./api";

/**
 * The signed-in doctor. Filled from the API's auth endpoints rather than set
 * by hand, so every way of signing in or out goes through the same reducers.
 */
interface AuthState {
  doctor: Doctor | null;
  /** False until the stored session has been read on the client. */
  ready: boolean;
}

const initialState: AuthState = { doctor: null, ready: false };

const { getMe, login, logout, completeOnboarding } = docmemApi.endpoints;

export const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addMatcher(getMe.matchFulfilled, (state, { payload }) => {
        state.doctor = payload;
        state.ready = true;
      })
      .addMatcher(getMe.matchRejected, (state) => {
        state.ready = true;
      })
      .addMatcher(isAnyOf(login.matchFulfilled, completeOnboarding.matchFulfilled), (state, { payload }) => {
        state.doctor = payload;
        state.ready = true;
      })
      .addMatcher(logout.matchFulfilled, (state) => {
        state.doctor = null;
      });
  },
  selectors: {
    selectDoctor: (s) => s.doctor,
    selectAuthReady: (s) => s.ready,
  },
});

export const { selectDoctor, selectAuthReady } = authSlice.selectors;
