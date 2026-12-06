import Script from "next/script";

import { extractInlineScripts, getTrackingSettings } from "@/lib/storefront/tracking";

/**
 * Storefront tracking scripts — injected server-side from StoreSetting
 * (managed at /admin/settings → "ট্র্যাকিং ও স্ক্রিপ্ট").
 * Renders only what is configured: GTM, GA4 gtag, Meta Pixel, TikTok Pixel
 * and admin-provided custom head/body scripts. Nothing renders when empty.
 */
export async function TrackingScripts() {
  const s = await getTrackingSettings();

  const customHead = extractInlineScripts(s.customHeadScripts);
  const customBody = extractInlineScripts(s.customBodyScripts);

  return (
    <>
      {/* ── Google Tag Manager ── */}
      {s.gtmContainerId && (
        <Script id="kb-gtm" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${s.gtmContainerId}');`}
        </Script>
      )}

      {/* ── GA4 gtag.js ── */}
      {s.ga4MeasurementId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${s.ga4MeasurementId}`}
            strategy="afterInteractive"
          />
          <Script id="kb-ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${s.ga4MeasurementId}');`}
          </Script>
        </>
      )}

      {/* ── Meta Pixel ── */}
      {s.metaPixelId && (
        <Script id="kb-meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${s.metaPixelId}'${s.metaTestEventCode ? `,'${s.metaTestEventCode}'` : ""});fbq('track','PageView');`}
        </Script>
      )}

      {/* ── TikTok Pixel ── */}
      {s.tiktokPixelId && (
        <Script id="kb-tiktok-pixel" strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${s.tiktokPixelId}');ttq.page();}(window,document,'ttq');`}
        </Script>
      )}

      {/* ── admin custom head scripts ── */}
      {customHead.map((body, i) => (
        <Script key={`kb-custom-head-${i}`} id={`kb-custom-head-${i}`} strategy="afterInteractive">
          {body}
        </Script>
      ))}

      {/* ── admin custom body scripts (end of body) ── */}
      {customBody.map((body, i) => (
        <Script key={`kb-custom-body-${i}`} id={`kb-custom-body-${i}`} strategy="afterInteractive">
          {body}
        </Script>
      ))}
    </>
  );
}
