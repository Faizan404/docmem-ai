import { combineSlices, configureStore, createListenerMiddleware, isAnyOf } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector, useStore } from "react-redux";
import { docmemApi } from "./api";
import { authSlice } from "./auth-slice";
import { noteEditActions, reviewSlice } from "./review-slice";

const rootReducer = combineSlices(docmemApi, authSlice, reviewSlice);

const listener = createListenerMiddleware();

/**
 * Autosave: 400 ms after the doctor's last edit, persist the note.
 * Each new edit cancels the pending save, so typing produces one request.
 */
listener.startListening({
  matcher: isAnyOf(...noteEditActions),
  effect: async (_action, api) => {
    api.cancelActiveListeners();
    await api.delay(400);
    const { visitId, note } = (api.getState() as RootState).review;
    if (visitId && note) api.dispatch(docmemApi.endpoints.saveNote.initiate({ id: visitId, note }));
  },
});

/** A store per browser tab. Made inside StoreProvider, never shared across requests. */
export function makeStore() {
  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().prepend(listener.middleware).concat(docmemApi.middleware),
  });
  // Refetch on window focus / reconnect, which matters for an installed PWA.
  setupListeners(store.dispatch);
  return store;
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof rootReducer>;
export type AppDispatch = AppStore["dispatch"];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();
