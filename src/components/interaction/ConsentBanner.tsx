import { useEffect, useState } from 'react';
import { analyticsEnabled, setConsent, useConsent } from '../../lib/analytics';
import { afterIntro } from '../../lib/introSignal';
import { useLocale } from '../../state/locale';

const button =
  'min-h-10 rounded-md px-4 font-body text-mono font-semibold transition-[background-color,border-color,color] duration-200 ease-out-cubic';

/**
 * Analytics consent (src/lib/analytics.ts): a slim, non-blocking bar at the bottom, shown once the
 * on-load intro is over and only while no choice is stored. Nothing is tracked before Accept.
 */
export function ConsentBanner() {
  const { t } = useLocale();
  const consent = useConsent();
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => afterIntro(() => setIntroDone(true)), []);

  if (!analyticsEnabled || consent !== null || !introDone) return null;

  return (
    <section
      aria-label={t.consentRegion}
      className="fixed inset-x-4 bottom-4 z-consent mx-auto flex max-w-2xl flex-col gap-3 panel p-4 sm:flex-row sm:items-center sm:gap-4"
    >
      <p className="flex-1 text-mono text-fg-2">{t.consentText}</p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => setConsent('denied')}
          className={`${button} border border-edge-strong bg-base-1/50 text-fg hover:border-neon hover:text-neon`}
        >
          {t.consentDecline}
        </button>
        <button
          type="button"
          onClick={() => setConsent('granted')}
          className={`${button} bg-warm text-on-neon hover:bg-warm-soft`}
        >
          {t.consentAccept}
        </button>
      </div>
    </section>
  );
}
