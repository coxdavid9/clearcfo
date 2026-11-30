"use client";

import { useEffect, useRef } from "react";
import { whenAnalyticsReady } from "./AnalyticsPageView";

export default function DemoViewEvent({ gaId, pixelId }: { gaId?: string; pixelId?: string }) {
  const gaSent = useRef(false);
  const metaSent = useRef(false);
  useEffect(() => {
    const ga = whenAnalyticsReady("ga", !!gaId, () => {
      if (gaSent.current) return;
      gaSent.current = true;
      window.gtag?.("event", "demo_view");
    });
    const meta = whenAnalyticsReady("meta", !!pixelId, () => {
      if (metaSent.current) return;
      metaSent.current = true;
      window.fbq?.("trackCustom", "DemoView");
    });
    return () => { ga?.(); meta?.(); };
  }, [gaId, pixelId]);
  return null;
}
