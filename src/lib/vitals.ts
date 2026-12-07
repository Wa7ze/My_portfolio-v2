import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals';

/*
 * Real-user speed monitoring: Core Web Vitals (LCP, INP, CLS) plus FCP and TTFB from real visits,
 * sent to Google Analytics 4 as events (GA4's recommended pattern). This module is its own lazy
 * chunk, loaded by lib/analytics.ts only after the visitor accepted analytics: no consent, no code,
 * no measurement. Withdrawing consent later sets GA's disable flag, so nothing more is sent.
 */
let started = false;

function send(metric: Metric) {
  window.gtag?.('event', metric.name, {
    // GA4 wants integers: CLS is a unitless score, so it is scaled ×1000.
    value: Math.round(metric.name === 'CLS' ? metric.delta * 1000 : metric.delta),
    metric_id: metric.id,
    metric_value: metric.value,
    metric_delta: metric.delta,
    metric_rating: metric.rating,
    non_interaction: true,
  });
}

export function reportVitals(): void {
  if (started) return;
  started = true;
  onLCP(send);
  onINP(send);
  onCLS(send);
  onFCP(send);
  onTTFB(send);
}
