import { useSyncExternalStore } from "react";

export type StoreListener = () => void;
export type StateUpdater<S> = S | ((prev: S) => S);

export interface Store<S> {
  getState: () => S;
  setState: (updater: StateUpdater<S>) => void;
  subscribe: (listener: StoreListener) => () => void;
  /** Selectors must return referentially stable values for a given state snapshot. */
  useStore: {
    (): S;
    <T>(selector: (state: S) => T): T;
  };
}

export function createStore<S>(initialState: S): Store<S> {
  let state = initialState;
  const listeners = new Set<StoreListener>();

  const getState = (): S => state;

  const setState = (updater: StateUpdater<S>): void => {
    const next = typeof updater === "function" ? (updater as (prev: S) => S)(state) : updater;
    if (Object.is(next, state)) return;
    state = next;
    for (const listener of listeners) {
      listener();
    }
  };

  const subscribe = (listener: StoreListener): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  function useStore(): S;
  function useStore<T>(selector: (s: S) => T): T;
  function useStore<T>(selector?: (s: S) => T): S | T {
    return useSyncExternalStore(
      subscribe,
      () => (selector ? selector(state) : state),
      () => (selector ? selector(state) : state),
    );
  }

  return { getState, setState, subscribe, useStore };
}

export function createReducerStore<S, A>(
  initialState: S,
  reducer: (state: S, action: A) => S,
): Store<S> & { dispatch: (action: A) => void } {
  const store = createStore(initialState);
  return {
    ...store,
    dispatch(action: A): void {
      store.setState((prev) => reducer(prev, action));
    },
  };
}
