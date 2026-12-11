import { useSyncExternalStore } from "react";

const CONVERSATION_ID_KEY = "rag_conversation_id";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getConversationId(): string | null {
  try {
    return localStorage.getItem(CONVERSATION_ID_KEY);
  } catch {
    return null;
  }
}

export function getOrCreateConversationId(): string {
  const cached = getConversationId();
  if (cached) return cached;

  const id = crypto.randomUUID();
  setConversationId(id);
  return id;
}

export function setConversationId(id: string): void {
  try {
    localStorage.setItem(CONVERSATION_ID_KEY, id);
  } catch {
    // Storage may be unavailable in private browsing; in-memory callers still use the id.
  }
  listeners.forEach((listener) => listener());
}

export function useConversationId(): string {
  return useSyncExternalStore(subscribe, getOrCreateConversationId, getOrCreateConversationId);
}
