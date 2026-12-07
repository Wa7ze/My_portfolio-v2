import { useSyncExternalStore } from 'react';
import { site } from '../content/site';

/*
 * Google Analytics 4, consent first (user decision 2026-12-05):
 *  - nothing from Google loads and no cookie is set until the visitor presses Accept;
 *  - the choice is kept in localStorage; "Cookie settings" in the footer clears it (the banner returns);
 *  - Decline / withdraw disables GA for the visit and deletes its cookies.
 * Page views, scrolls, outbound clicks and the CV download are GA4 "enhanced measurement".
 * Real-user speed (Core Web Vitals: lib/vitals.ts) is a lazy chunk loaded with GA, after consent.
 * Off while `site.gaMeasurementId` is empty, in dev, under ?debug and on any host but the live one.
 */
export type Consent = 'granted' | 'denied' | null;

const KEY = 'analytics.consent';
const GA_ID: string = site.gaMeasurementId;
const LIVE_HOST = new URL(site.url).hostname;

export const analyticsEnabled =
  GA_ID !== '' &&
  import.meta.env.PROD &&
  window.location.hostname === LIVE_HOST &&
  !new URLSearchParams(window.location.search).has('debug');

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function read(): Consent {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

let consent: Consent = read();
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = false;
  if (loaded) {
    window.gtag?.('config', GA_ID); // accepted again after a withdrawal in the same visit
    return;
  }
  loaded = true;
  window.dataLayer = window.dataLayer ?? [];
  window.gtag = function gtag() {
    // gtag.js expects the `arguments` object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments);
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
  void import('./vitals').then((m) => m.reportVitals());
}

/** Off the critical path: after the browser is idle (the boot and intro come first). */
function loadWhenIdle() {
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
  idle(() => {
    if (consent === 'granted') load();
  });
}

function disable() {
  (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = true;
  const domain = window.location.hostname;
  document.cookie.split(';').forEach((c) => {
    const name = c.split('=')[0]?.trim() ?? '';
    if (!name.startsWith('_ga')) return;
    for (const d of ['', `; domain=${domain}`, `; domain=.${domain}`])
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
  });
}

/** Starts GA if the visitor already accepted on an earlier visit (called once from main). */
export function startAnalytics(): void {
  if (analyticsEnabled && consent === 'granted') loadWhenIdle();
}

export function setConsent(next: Consent): void {
  consent = next;
  try {
    if (next) window.localStorage.setItem(KEY, next);
    else window.localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the choice applies to this visit only */
  }
  if (analyticsEnabled) {
    if (next === 'granted') loadWhenIdle();
    else disable();
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useConsent(): Consent {
  return useSyncExternalStore(subscribe, () => consent);
}
