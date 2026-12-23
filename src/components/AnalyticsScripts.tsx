"use client";

import { useEffect, useState } from "react";
import Script from "next/script";
import { hasAnalyticsConsent } from "@/lib/analytics";

const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || "";
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim() || "";

/**
 * Consent-aware GA4 + GTM loader.
 * Scripts only load after the user accepts the DPDP/privacy consent banner.
 */
export function AnalyticsScripts() {
  const [consented, setConsented] = useState(false);

  useEffect(() => {
    const sync = () => {
      const ok = hasAnalyticsConsent();
      setConsented(ok);
      if (!ok) {
        const w = window as unknown as { gtag?: (...args: unknown[]) => void };
        if (typeof w.gtag === "function") {
          w.gtag("consent", "update", { analytics_storage: "denied", ad_storage: "denied" });
        }
      }
    };
    const id = window.requestAnimationFrame(sync);
    window.addEventListener("storage", sync);
    window.addEventListener("dy-consent-granted", sync);
    window.addEventListener("dy-consent-revoked", sync);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("storage", sync);
      window.removeEventListener("dy-consent-granted", sync);
      window.removeEventListener("dy-consent-revoked", sync);
    };
  }, []);

  if (!consented || (!GA_ID && !GTM_ID)) return null;

  return (
    <>
      {GA_ID && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`}
            strategy="afterInteractive"
          />
          <Script id="ga4-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied'});gtag('config','${GA_ID}',{anonymize_ip:true${GTM_ID ? ",send_page_view:false" : ""}});`}
          </Script>
        </>
      )}
      {GTM_ID && (
        <Script id="gtm-init" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
      )}
    </>
  );
}
