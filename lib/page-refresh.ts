"use client";

import { useEffect, useRef } from "react";

/**
 * One refresh button in the top bar for the whole app. A page (or a data hook) registers the function that
 * reloads its data; the button runs every function registered by what is on screen. A page that registers
 * nothing is refreshed by the router instead, so the button is never dead.
 */
type Handler = () => unknown | Promise<unknown>;

const handlers = new Set<Handler>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((fn) => fn());

export function registerPageRefresh(handler: Handler): () => void {
  handlers.add(handler);
  notify();
  return () => {
    handlers.delete(handler);
    notify();
  };
}

export function hasPageRefresh() {
  return handlers.size > 0;
}

export function subscribePageRefresh(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Runs every registered reload. Resolves to how many ran and how many failed. */
export async function runPageRefresh(): Promise<{ ran: number; failed: number }> {
  const list = [...handlers];
  const results = await Promise.allSettled(list.map((fn) => Promise.resolve().then(fn)));
  return { ran: list.length, failed: results.filter((r) => r.status === "rejected").length };
}

/** Register the function that reloads this page's data. Always runs the latest version of `handler`. */
export function usePageRefresh(handler: Handler) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => registerPageRefresh(() => latest.current()), []);
}
