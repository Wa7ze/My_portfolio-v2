import '@fontsource-variable/unbounded';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/tilt-neon/400.css';
import './styles/global.css';
import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { EffectsLayer } from './components/interaction/EffectsLayer';
import { Ground } from './components/layout/Ground';
import { NetButton, ok } from './components/ui/NetButton';
import { PacketHead } from './components/ui/Panel';
import { wire } from './content/strings';
import { LostPak2D } from './notfound/LostPak2D';
import { EffectsProvider } from './state/effects';

/** The 3D lost packet: a lazy chunk, so the page's text paints first and three.js loads after. */
const Pak3D = lazy(() => import('./notfound/Pak3D'));

/**
 * 404 page (legacy lib/pages/not_found_page.dart), served by Netlify as dist/404.html with a real
 * 404 status. Shows the actual requested path. The lost packet is Pak 2.0 in 3D (the legacy
 * "lost Pak with ?" mood), floating on the same gravity-grid ground as the site.
 */
function NotFound() {
  const path = window.location.pathname + window.location.search;
  return (
    <>
      <Ground />
      <main className="relative z-content grid min-h-dvh place-items-center px-5 py-16">
        <div className="grid w-full max-w-5xl items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-12">
          <div className="relative mx-auto aspect-square w-full max-w-[24rem]" aria-hidden="true">
            <span className="lost-mark">?</span>
            <Suspense fallback={<LostPak2D />}>
              <Pak3D />
            </Suspense>
          </div>
          <div className="panel">
            <PacketHead>
              {/* The request that failed: the packet's own header. */}
              <p dir="ltr" className="flex items-start gap-2 break-all text-fg-2">
                <span
                  aria-hidden="true"
                  className="mt-[0.35em] size-1.5 shrink-0 rounded-pill bg-bad shadow-[0_0_8px_var(--color-bad)]"
                />
                <span>{wire.notFound.line(path)}</span>
              </p>
            </PacketHead>
            <div className="p-8 sm:p-10">
              <h1 className="font-display text-display font-semibold tracking-[-0.035em] text-fg">
                {wire.notFound.code}
              </h1>
              <p className="mt-4 text-lead text-fg-2">{wire.notFound.body}</p>
              <NetButton
                className="mt-8"
                label={wire.notFound.home}
                onRequest={() => {
                  window.location.assign('/');
                  return ok();
                }}
              />
            </div>
          </div>
        </div>
      </main>
      <div className="grain" aria-hidden="true" />
    </>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
createRoot(root).render(
  <StrictMode>
    <EffectsProvider>
      <NotFound />
      <EffectsLayer />
    </EffectsProvider>
  </StrictMode>,
);
