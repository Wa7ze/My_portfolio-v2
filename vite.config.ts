import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { seo } from './seo/plugin';

/**
 * Production HTML hygiene: strips every HTML comment from the shipped pages (developer notes stay in
 * the source, never in what visitors download).
 */
function stripHtmlComments(): Plugin {
  return {
    name: 'portfolio-strip-html-comments',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => html.replace(/<!--(?!\[if)[\s\S]*?-->\s*/g, ''),
    },
  };
}

/**
 * The scroll story is a lazy chunk (`import('./story/StoryRoot')`), and the boot loader waits for it.
 * Without a hint the browser only discovers it after `main` has downloaded and run; a modulepreload
 * link lets both download in parallel.
 */
function preloadStoryChunk(): Plugin {
  return {
    name: 'portfolio-preload-story',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.filename.endsWith('index.html') || !ctx.bundle) return html;
        const chunk = Object.values(ctx.bundle).find(
          (c) =>
            c.type === 'chunk' && c.isDynamicEntry && c.facadeModuleId?.endsWith('/src/story/StoryRoot.tsx'),
        );
        if (!chunk) throw new Error('preload-story: the StoryRoot chunk was not found');
        return [
          {
            tag: 'link',
            attrs: { rel: 'modulepreload', crossorigin: true, href: `/${chunk.fileName}` },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

// Two HTML entries: the single-page site and a static 404 page. Netlify serves
// dist/404.html with a real 404 status for any unmatched path (no SPA catch-all).
export default defineConfig({
  plugins: [react(), tailwindcss(), seo(), preloadStoryChunk(), stripHtmlComments()],
  // Multi-page app: no SPA fallback, so `vite preview` 404s unknown paths like Netlify does.
  appType: 'mpa',
  build: {
    target: 'es2022',
    // The 404 page's 3D head (three.js, ~165 kB gzip) is the largest chunk: lazy, 404-only.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
});
