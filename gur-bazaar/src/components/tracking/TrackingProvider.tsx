"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

import { trackEvent } from "@/lib/tracking/client";
import type { TrackingSettings } from "@/lib/storefront/tracking";

/**
 * TrackingProvider — client-side tracking bootstrap for the storefront.
 *
 * Server-fetched settings (StoreSetting via the layout) flow in as props:
 *   • Meta Pixel (fbq) base code        — when metaPixelId is set
 *   • GA4 gtag.js                       — when ga4MeasurementId is set
 *   • GTM container                     — when gtmContainerId is set
 *   • TikTok Pixel                      — when tiktokPixelId is set
 *   • admin custom head/body scripts    — when configured
 *
 * After mount it fires the unified trackEvent("PageView") on every route
 * change — one event_id fans out to the browser Pixel, GTM dataLayer and the
 * server-side CAPI/GA4 dispatcher via /api/tracking/event.
 */
export function TrackingProvider({ settings }: { settings: TrackingSettings }) {
  const pathname = usePathname();

  // Unified PageView on first paint + every client-side navigation.
  useEffect(() => {
    if (!pathname) return;
    trackEvent("PageView", {
      page_path: pathname,
      content_name: pathname,
    });
  }, [pathname]);

  const customHead = extractInlineScripts(settings.customHeadScripts);
  const customBody = extractInlineScripts(settings.customBodyScripts);

  return (
    <>
      {/* ── Google Tag Manager ── */}
      {settings.gtmContainerId && (
        <Script id="kb-gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${settings.gtmContainerId}');`}
        </Script>
      )}

      {/* ── GA4 gtag.js ── */}
      {settings.ga4MeasurementId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${settings.ga4MeasurementId}`}
            strategy="afterInteractive"
          />
          <Script id="kb-ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=window.gtag||gtag;gtag('js',new Date());gtag('config','${settings.ga4MeasurementId}');`}
          </Script>
        </>
      )}

      {/* ── Meta Pixel base code (PageView itself comes from the provider effect) ── */}
      {settings.metaPixelId && (
        <Script id="kb-meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${settings.metaPixelId}'${settings.metaTestEventCode ? `,'${settings.metaTestEventCode}'` : ""});`}
        </Script>
      )}

      {/* ── TikTok Pixel ── */}
      {settings.tiktokPixelId && (
        <Script id="kb-tiktok-pixel" strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${settings.tiktokPixelId}');ttq.page();}(window,document,'ttq');`}
        </Script>
      )}

      {/* ── admin custom head scripts ── */}
      {customHead.map((body, i) => (
        <Script key={`kb-custom-head-${i}`} id={`kb-custom-head-${i}`} strategy="afterInteractive">
          {body}
        </Script>
      ))}

      {/* ── admin custom body scripts ── */}
      {customBody.map((body, i) => (
        <Script key={`kb-custom-body-${i}`} id={`kb-custom-body-${i}`} strategy="afterInteractive">
          {body}
        </Script>
      ))}
    </>
  );
}

/** Extract inline JS bodies from admin-provided custom HTML script tags. */
function extractInlineScripts(html: string): string[] {
  if (!html) return [];
  const bodies: string[] = [];
  const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    const body = match[1]?.trim();
    if (body) bodies.push(body);
  }
  if (bodies.length === 0 && html.trim()) bodies.push(html.trim());
  return bodies;
}
