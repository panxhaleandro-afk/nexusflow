// Cookie-aware analytics utility
// Replace GA_MEASUREMENT_ID with your actual GA4 ID to activate tracking

const GA_MEASUREMENT_ID = "";

function hasAnalyticsConsent(): boolean {
  try {
    const raw = localStorage.getItem("cookie_consent");
    if (!raw) return false;
    const consent = JSON.parse(raw);
    return consent.analytics === true;
  } catch {
    return false;
  }
}

let gtagLoaded = false;

function ensureGtag() {
  if (gtagLoaded || !GA_MEASUREMENT_ID || typeof window === "undefined") return;
  if (!hasAnalyticsConsent()) return;

  const script = document.createElement("script");
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
  script.async = true;
  document.head.appendChild(script);

  (window as any).dataLayer = (window as any).dataLayer || [];
  function gtag(...args: any[]) {
    // Google Analytics only accepts the arguments object here, not an array.
    // eslint-disable-next-line prefer-rest-params
    (window as any).dataLayer.push(arguments);
  }
  (window as any).gtag = gtag;
  gtag("js", new Date());
  gtag("config", GA_MEASUREMENT_ID, { send_page_view: false });

  gtagLoaded = true;
}

export function trackPageView(path: string) {
  if (!hasAnalyticsConsent()) return;
  ensureGtag();
  (window as any).gtag?.("event", "page_view", { page_path: path });
}

export function trackEvent(name: string, params?: Record<string, any>) {
  if (!hasAnalyticsConsent()) return;
  ensureGtag();
  (window as any).gtag?.("event", name, params);
}
