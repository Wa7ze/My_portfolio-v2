import { s0Idea } from './s0-idea';
import { s1Received } from './s1-received';
import { s2Development } from './s2-development';
import { s3Update } from './s3-update';
import { s4Ship } from './s4-ship';
import { s5Delivered } from './s5-delivered';
import type { StoryScene } from './types';

/**
 * Scene registry ("Life of a Request", spec: STORY.md; how-to: docs/STORY_DEV.md). Order = story
 * order = world order (scene i sits at x = i × 1920). Adding or replacing a section is one scene file
 * plus one entry here; the guiding line, head loop and camera adapt automatically.
 */
export const scenes: readonly StoryScene[] = [
  s0Idea,
  s1Received,
  s2Development,
  s3Update,
  s4Ship,
  s5Delivered,
];

export type { ProgressRange, Role, SceneBuildContext, StoryScene } from './types';
