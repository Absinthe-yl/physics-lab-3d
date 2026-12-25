type AnalyticsEventData = Record<string, string | number | boolean | null | undefined>;

interface UmamiTracker {
  track: (eventName?: string, eventData?: AnalyticsEventData) => void;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const analyticsHost = import.meta.env.VITE_UMAMI_HOST_URL?.trim();
const analyticsWebsiteId = import.meta.env.VITE_UMAMI_WEBSITE_ID?.trim();

let analyticsInitialized = false;

export function initializeAnalytics(): void {
  if (
    analyticsInitialized ||
    !analyticsHost ||
    !analyticsWebsiteId ||
    typeof document === 'undefined'
  ) {
    return;
  }

  analyticsInitialized = true;

  const script = document.createElement('script');
  script.defer = true;
  script.src = `${analyticsHost.replace(/\/$/, '')}/script.js`;
  script.dataset.websiteId = analyticsWebsiteId;
  script.dataset.hostUrl = analyticsHost.replace(/\/$/, '');
  document.head.appendChild(script);
}

export function trackAnalyticsEvent(
  eventName: string,
  eventData?: AnalyticsEventData
): void {
  window.umami?.track(eventName, eventData);
}

