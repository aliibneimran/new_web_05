/**
 * Client-side tracking helper — the ONE unified entry point used across the
 * storefront. For every event it:
 *   1. generates (or reuses) a UUID-v4 `event_id` for Meta deduplication
 *   2. reads `_fbp` / `_fbc` cookies + derives fbc from ?fbclid when absent
 *   3. fires the browser Meta Pixel event with `{ eventID }`
 *   4. pushes into the GTM dataLayer
 *   5. sends the GA4 event via gtag() (skipped for PageView — gtag config
 *      already collects page_view)
 *   6. POSTs the exact same event_id + payload to /api/tracking/event so the
 *      server can dispatch Meta CAPI + GA4 Measurement Protocol
 *
 * Safe to import from any client component or zustand store; every step is
 * individually guarded and never throws.
 */

import { GA4_EVENT_MAP, type TrackingEventName, type TrackingPayload } from "./types";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
    dataLayer?: Record<string, unknown>[];
  }
}

export interface TrackEventOptions {
  /** reuse an existing UUID (e.g. the Purchase event_id sent with the order) */
  eventId?: string;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** Meta click id from ?fbclid → canonical `fb.1.<ts>.<fbclid>` format. */
function deriveFbc(): string | null {
  if (typeof window === "undefined") return null;
  const fbclid = new URLSearchParams(window.location.search).get("fbclid");
  if (!fbclid) return null;
  return `fb.1.${Math.floor(Date.now() / 1000)}.${fbclid}`;
}

/** GA4 client id from the `_ga` cookie (GA1.1.<cid>.<cid>). */
function getGaClientId(): string | null {
  const ga = getCookie("_ga");
  if (!ga) return null;
  const parts = ga.split(".");
  if (parts.length >= 4) return `${parts[2]}.${parts[3]}`;
  return null;
}

/** UUID v4 with a non-crypto fallback for old browsers. */
export function newEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxxyxxxxyxxxxyxxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Fire a tracking event through every configured channel.
 * Returns the event_id used (also reused for the server-side dispatch).
 */
export function trackEvent(
  eventName: TrackingEventName,
  payload: TrackingPayload = {},
  options: TrackEventOptions = {}
): string | null {
  if (typeof window === "undefined") return null;

  const eventId = options.eventId ?? newEventId();
  const fbp = getCookie("_fbp");
  const fbc = getCookie("_fbc") ?? deriveFbc();
  const gaClientId = getGaClientId();

  try {
    // 1 ── Meta Pixel (browser) — eventID enables server/browser dedup
    window.fbq?.("track", eventName, payload, { eventID: eventId });
  } catch {
    /* pixel not loaded or blocked */
  }

  try {
    // 2 ── GTM dataLayer
    window.dataLayer = window.dataLayer ?? [];
    window.dataLayer.push({ event: eventName, event_id: eventId, ...payload });
  } catch {
    /* GTM not loaded */
  }

  try {
    // 3 ── GA4 (browser) — skip PageView: gtag('config') already collects it
    if (eventName !== "PageView") {
      window.gtag?.("event", GA4_EVENT_MAP[eventName] ?? eventName, {
        ...payload,
        currency: payload.currency ?? "BDT",
      });
    }
  } catch {
    /* GA4 not loaded */
  }

  try {
    // 4 ── server ingestion → Meta CAPI + GA4 Measurement Protocol
    const body = JSON.stringify({
      eventId,
      eventName,
      payload,
      fbp,
      fbc,
      gaClientId,
      pageUrl: window.location.href,
    });
    void fetch("/api/tracking/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      /* network/blocked — server events are best-effort */
    });
  } catch {
    /* ignore */
  }

  return eventId;
}
