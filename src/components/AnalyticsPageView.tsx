"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

export function whenAnalyticsReady(
  tracker: "ga" | "meta",
  enabled: boolean,
  send: () => void,
) {
  if (!enabled) return;
  if (tracker === "ga" ? window.gtag : window.fbq) {
    send();
    return;
  }
  const event = "clearcfo-analytics-" + tracker;
  window.addEventListener(event, send, { once: true });
  return () => window.removeEventListener(event, send);
}

export default function AnalyticsPageView({ gaId, pixelId }: { gaId?: string; pixelId?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastGa = useRef<string | null>(null);
  const lastMeta = useRef<string | null>(null);
  // Forward campaign tags only; auth and billing links can carry sensitive parameters.
  const campaign = new URLSearchParams();
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = searchParams.get(key);
    if (value) campaign.set(key, value);
  }
  const query = campaign.toString();
  const navigation = pathname + "?" + searchParams.toString();
  const url = pathname + (query ? "?" + query : "");

  useEffect(() => {
    const ga = whenAnalyticsReady("ga", !!gaId, () => {
      if (lastGa.current === navigation) return;
      lastGa.current = navigation;
      window.gtag?.("event", "page_view", { page_path: url, page_location: window.location.origin + url });
    });
    const meta = whenAnalyticsReady("meta", !!pixelId, () => {
      if (lastMeta.current === navigation) return;
      lastMeta.current = navigation;
      window.fbq?.("track", "PageView");
    });
    return () => { ga?.(); meta?.(); };
  }, [navigation, url, gaId, pixelId]);

  return null;
}
