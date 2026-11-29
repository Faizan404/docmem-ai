import type { ClinicalNote, PrescriptionField } from "@docmem/shared-types";
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

/**
 * The note open on the review screen. Every edit the doctor can make is a
 * pure reducer here, so the rules (e.g. removing a drug resolves its alerts)
 * live in one testable place instead of inside components.
 */
interface ReviewState {
  visitId: string | null;
  note: ClinicalNote | null;
  /** Medicine currently pointed at; links transcript, Rx row, alert and thread. */
  activeRxId: string | null;
}

const initialState: ReviewState = { visitId: null, note: null, activeRxId: null };

type ProseField = "subjective" | "objective" | "plan";

export const reviewSlice = createSlice({
  name: "review",
  initialState,
  reducers: {
    reviewOpened(state, { payload }: PayloadAction<{ visitId: string; note: ClinicalNote }>) {
      state.visitId = payload.visitId;
      state.note = payload.note;
      state.activeRxId = null;
    },
    reviewClosed() {
      return initialState;
    },
    rxActivated(state, { payload }: PayloadAction<string | null>) {
      state.activeRxId = payload;
    },
    proseEdited(state, { payload }: PayloadAction<{ field: ProseField; value: string | null }>) {
      if (state.note) state.note[payload.field] = payload.value;
    },
    rxFieldEdited(state, { payload }: PayloadAction<{ rxId: string; field: PrescriptionField; value: string }>) {
      const rx = state.note?.prescription.find((r) => r.id === payload.rxId);
      if (!rx) return;
      // The generic name is required; every other field may be cleared to "not said".
      if (payload.field === "generic") rx.generic = payload.value;
      else rx[payload.field] = payload.value.trim() ? payload.value : null;
    },
    alertResolved(state, { payload }: PayloadAction<{ alertId: string; resolution: string }>) {
      const alert = state.note?.alerts.find((a) => a.id === payload.alertId);
      if (alert) {
        alert.resolved = true;
        alert.resolution = payload.resolution;
      }
    },
    /** Removes a medicine and resolves every open alert that was about it. */
    rxRemoved(state, { payload: rxId }: PayloadAction<string>) {
      const note = state.note;
      if (!note) return;
      const rx = note.prescription.find((r) => r.id === rxId);
      note.prescription = note.prescription.filter((r) => r.id !== rxId);
      for (const a of note.alerts) {
        if (a.prescriptionId === rxId && !a.resolved) {
          a.resolved = true;
          a.resolution = `${rx?.brand ?? rx?.generic ?? "Medicine"} removed from the prescription`;
        }
      }
      if (state.activeRxId === rxId) state.activeRxId = null;
    },
  },
  selectors: {
    selectReviewNote: (s) => s.note,
    selectReviewVisitId: (s) => s.visitId,
    selectActiveRxId: (s) => s.activeRxId,
  },
});

export const { reviewOpened, reviewClosed, rxActivated, proseEdited, rxFieldEdited, alertResolved, rxRemoved } =
  reviewSlice.actions;
export const { selectReviewNote, selectReviewVisitId, selectActiveRxId } = reviewSlice.selectors;

/** Actions that change the note itself (and so should be autosaved). */
export const noteEditActions = [proseEdited, rxFieldEdited, alertResolved, rxRemoved] as const;
