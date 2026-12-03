/**
 * "The story is mounted" hand-off (the story is a lazy chunk: STORY.md "Performance budget",
 * Loading). The boot loader waits for it, so the intro can take over the screen before the content
 * shows. If the chunk fails or takes too long, the site boots without it after STORY_WAIT_MS.
 */
const STORY_WAIT_MS = 8000;
let resolveReady: () => void = () => {};
const ready = new Promise<void>((r) => (resolveReady = r));

export function markStoryReady(): void {
  resolveReady();
}

/** Resolves once the story has mounted (or after the timeout); `timedOut` tells which. */
export function whenStoryReady(): Promise<{ timedOut: boolean }> {
  return Promise.race([
    ready.then(() => ({ timedOut: false })),
    new Promise<{ timedOut: boolean }>((r) => window.setTimeout(() => r({ timedOut: true }), STORY_WAIT_MS)),
  ]);
}
