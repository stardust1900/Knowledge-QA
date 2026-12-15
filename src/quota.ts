import { useSyncExternalStore } from "react";

export const DAILY_QUESTION_LIMIT = 3;

const DEVICE_ID_KEY = "rag_device_id";
const QUOTA_KEY = "rag_daily_quota";
const listeners = new Set<() => void>();

interface StoredQuota {
  date: string;
  used: number;
  deviceId: string;
}

export interface DailyQuota {
  date: string;
  used: number;
  remaining: number;
  limit: number;
}

let memoryDeviceId: string | null = null;
let memoryQuota: StoredQuota | null = null;
let storageDisabled = false;
let cachedSnapshot: DailyQuota | null = null;

let externalListenersAttached = false;
let midnightTimer: ReturnType<typeof setTimeout> | null = null;

function createDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `device-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getStorage(): Storage | null {
  if (storageDisabled || typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    storageDisabled = true;
    return null;
  }
}

function getDeviceId(): string {
  const storage = getStorage();
  if (storage) {
    try {
      const existing = storage.getItem(DEVICE_ID_KEY);
      if (existing) {
        memoryDeviceId = existing;
        return existing;
      }

      const created = createDeviceId();
      storage.setItem(DEVICE_ID_KEY, created);
      memoryDeviceId = created;
      return created;
    } catch {
      storageDisabled = true;
    }
  }

  if (!memoryDeviceId) memoryDeviceId = createDeviceId();
  return memoryDeviceId;
}

function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readStoredQuota(deviceId: string): StoredQuota | null {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(QUOTA_KEY);
      if (!raw) return null;

      const parsed = JSON.parse(raw) as Partial<StoredQuota>;
      if (
        parsed.deviceId !== deviceId ||
        typeof parsed.date !== "string" ||
        typeof parsed.used !== "number" ||
        !Number.isFinite(parsed.used)
      ) {
        return null;
      }

      return {
        deviceId,
        date: parsed.date,
        used: Math.max(0, Math.floor(parsed.used)),
      };
    } catch {
      // A malformed value should not break the page; treat it as a fresh day.
      return null;
    }
  }

  return memoryQuota?.deviceId === deviceId ? memoryQuota : null;
}

function writeStoredQuota(quota: StoredQuota): void {
  memoryQuota = quota;

  const storage = getStorage();
  if (!storage) return;

  try {
    storage.setItem(QUOTA_KEY, JSON.stringify(quota));
  } catch {
    storageDisabled = true;
  }
}

function readQuota(): DailyQuota {
  const date = getLocalDateKey();
  const deviceId = getDeviceId();
  const stored = readStoredQuota(deviceId);
  const used =
    stored && stored.date === date
      ? Math.min(Math.max(0, stored.used), DAILY_QUESTION_LIMIT)
      : 0;

  return {
    date,
    used,
    remaining: DAILY_QUESTION_LIMIT - used,
    limit: DAILY_QUESTION_LIMIT,
  };
}

function getQuotaSnapshot(): DailyQuota {
  const next = readQuota();
  if (
    cachedSnapshot &&
    cachedSnapshot.date === next.date &&
    cachedSnapshot.used === next.used &&
    cachedSnapshot.limit === next.limit
  ) {
    return cachedSnapshot;
  }

  cachedSnapshot = next;
  return next;
}

function notify(): void {
  cachedSnapshot = null;
  listeners.forEach((listener) => listener());
}

function scheduleMidnightRefresh(): void {
  if (!externalListenersAttached || midnightTimer) return;

  const now = new Date();
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const delay = Math.max(1000, nextMidnight.getTime() - now.getTime() + 500);

  midnightTimer = setTimeout(() => {
    midnightTimer = null;
    notify();
    scheduleMidnightRefresh();
  }, delay);
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== QUOTA_KEY && event.key !== DEVICE_ID_KEY) {
    return;
  }
  notify();
}

function handleFocus(): void {
  notify();
  scheduleMidnightRefresh();
}

function handleVisibilityChange(): void {
  if (document.visibilityState !== "visible") return;
  notify();
  scheduleMidnightRefresh();
}

function attachExternalListeners(): void {
  if (externalListenersAttached || typeof window === "undefined") return;

  externalListenersAttached = true;
  window.addEventListener("storage", handleStorage);
  window.addEventListener("focus", handleFocus);
  document.addEventListener("visibilitychange", handleVisibilityChange);
  scheduleMidnightRefresh();
}

function detachExternalListeners(): void {
  if (!externalListenersAttached || typeof window === "undefined") return;

  externalListenersAttached = false;
  window.removeEventListener("storage", handleStorage);
  window.removeEventListener("focus", handleFocus);
  document.removeEventListener("visibilitychange", handleVisibilityChange);

  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  attachExternalListeners();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) detachExternalListeners();
  };
}

/**
 * Consumes one question from today's allowance.
 * Returns null when the browser has already used all questions for the day.
 */
export function consumeQuestion(): DailyQuota | null {
  const current = getQuotaSnapshot();
  if (current.remaining <= 0) return null;

  const date = getLocalDateKey();
  const used = current.date === date ? current.used + 1 : 1;
  writeStoredQuota({ date, used, deviceId: getDeviceId() });

  cachedSnapshot = {
    date,
    used,
    remaining: DAILY_QUESTION_LIMIT - used,
    limit: DAILY_QUESTION_LIMIT,
  };
  listeners.forEach((listener) => listener());

  return cachedSnapshot;
}

export function useDailyQuota(): DailyQuota {
  return useSyncExternalStore(subscribe, getQuotaSnapshot, getQuotaSnapshot);
}
