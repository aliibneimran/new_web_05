/**
 * Shared tracking event contract — used by the client helper
 * (lib/tracking/client.ts), the ingestion API (/api/tracking/event) and the
 * server dispatchers (lib/tracking/server.ts).
 *
 * Internal names follow the Meta Pixel standard so the same string works for
 * fbq() AND the Conversions API; GA4 names are mapped separately.
 */

export const TRACKING_EVENT_NAMES = [
  "PageView",
  "ViewContent",
  "AddToCart",
  "InitiateCheckout",
  "Purchase",
  "Search",
] as const;

export type TrackingEventName = (typeof TRACKING_EVENT_NAMES)[number];

export function isTrackingEventName(value: string): value is TrackingEventName {
  return (TRACKING_EVENT_NAMES as readonly string[]).includes(value);
}

/** Internal (Meta-standard) name → GA4 recommended event name. */
export const GA4_EVENT_MAP: Record<TrackingEventName, string> = {
  PageView: "page_view",
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
  Search: "search",
};

/** Payload shape conventions (subset used by the dispatchers): */
export interface TrackingContent {
  id: string;
  quantity?: number;
  item_price?: number;
}

export interface TrackingPayload {
  /** Meta/GA4 standard commerce fields */
  value?: number;
  currency?: string;
  content_ids?: string[];
  content_name?: string;
  content_type?: string;
  contents?: TrackingContent[];
  num_items?: number;
  order_id?: string;
  search_string?: string;
  /** any extra context the caller wants to attach */
  [key: string]: unknown;
}

/** Body sent by the client helper to POST /api/tracking/event */
export interface TrackingIngestBody {
  eventId: string;
  eventName: TrackingEventName;
  payload?: TrackingPayload;
  fbp?: string | null;
  fbc?: string | null;
  gaClientId?: string | null;
  pageUrl?: string | null;
}
