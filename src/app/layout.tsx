import { Suspense } from "react";
import Script from "next/script";
import AnalyticsPageView from "../components/AnalyticsPageView";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClearCFO | AI-Powered Financial Intelligence",
  description: "Turn financial data into clear insights, prioritized actions, and better business decisions with ClearCFO.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const gaId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  const pixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID;
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">
        {children}
        {gaId && /^G-[A-Z0-9]+$/.test(gaId) && <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
          <Script id="clearcfo-ga" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            window.gtag = function(){ window.dataLayer.push(arguments); };
            gtag('js', new Date());
            gtag('config', ${JSON.stringify(gaId)}, { send_page_view: false });
            window.dispatchEvent(new Event('clearcfo-analytics-ga'));
          `}</Script>
        </>}
        {pixelId && /^\d+$/.test(pixelId) &&
          <Script id="clearcfo-meta" strategy="afterInteractive">{`
            !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){
            n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
            s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
            (window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', ${JSON.stringify(pixelId)});
            window.dispatchEvent(new Event('clearcfo-analytics-meta'));
          `}</Script>
        }
        {(gaId || pixelId) && <Suspense fallback={null}>
          <AnalyticsPageView gaId={gaId} pixelId={pixelId} />
        </Suspense>}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (() => {
                const removeFileAcceptFilter = () => {
                  document
                    .querySelectorAll('input[type="file"][accept]')
                    .forEach((input) => input.removeAttribute("accept"));
                };

                removeFileAcceptFilter();

                new MutationObserver(removeFileAcceptFilter).observe(document.documentElement, {
                  childList: true,
                  subtree: true,
                });
              })();
            `,
          }}
        />
      </body>
    </html>
  );
}
