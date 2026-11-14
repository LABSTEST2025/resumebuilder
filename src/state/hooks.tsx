"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";

import type { StorageLike } from "./persistence";
import { createAppStore } from "./store";
import type { AppAction, AppState, AppStore } from "./types";

const AppStoreContext = createContext<AppStore | null>(null);

/** `localStorage` when the browser exposes it; `null` on the server or when denied. */
function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface AppStoreProviderProps {
  /** Injectable store (tests, e2e); otherwise one is created from localStorage. */
  store?: AppStore;
  children: ReactNode;
}

/**
 * Provides the store to the client tree and hydrates it once on mount. The
 * workspace is expected to render only after `hydrated` to avoid an empty-CV
 * flash (UX §4.1.5).
 */
export function AppStoreProvider({ store, children }: AppStoreProviderProps): ReactElement {
  const [appStore] = useState<AppStore>(() => store ?? createAppStore(browserStorage()));

  useEffect(() => {
    appStore.dispatch({ type: "store/hydrate" });
  }, [appStore]);

  return <AppStoreContext.Provider value={appStore}>{children}</AppStoreContext.Provider>;
}

function useAppStore(): AppStore {
  const store = useContext(AppStoreContext);
  if (store === null) {
    throw new Error("useAppState and useAppDispatch must be used inside <AppStoreProvider>.");
  }
  return store;
}

export function useAppState<T>(selector: (state: AppState) => T): T {
  const store = useAppStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return selector(state);
}

export function useAppDispatch(): (action: AppAction) => void {
  return useAppStore().dispatch;
}
