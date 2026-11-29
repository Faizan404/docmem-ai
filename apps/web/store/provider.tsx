"use client";

import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { docmemApi } from "./api";
import { makeStore } from "./index";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // Lazy initial state: one store for the lifetime of this tab.
  const [store] = useState(makeStore);

  // Read the saved session on the client only; the server has no localStorage.
  useEffect(() => {
    const sub = store.dispatch(docmemApi.endpoints.getMe.initiate());
    return () => sub.unsubscribe();
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
