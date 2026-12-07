// Self-hosted faces (variable where available; unicode-range subsets load only when used).
// Display: Unbounded (Latin; fetched at the boot hand-off, lib/displayFont.ts) + Alexandria (Arabic).
// Neon signage: Tilt Neon (static 400: its axes are never animated). Body: Space Grotesk +
// IBM Plex Sans Arabic (2 weights). Code and wire text: JetBrains Mono.
import '@fontsource-variable/alexandria';
import '@fontsource/tilt-neon/400.css';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import './styles/global.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startAnalytics } from './lib/analytics';
import { startQuality } from './lib/quality';

// Quality tier first (html[data-tier] drives the CSS before the first paint).
startQuality();
// Google Analytics only if the visitor accepted on an earlier visit (consent banner otherwise).
startAnalytics();

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
