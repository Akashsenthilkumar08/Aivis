export const SEARCH_ENGINE_NAME = 'Internet King';

export type AnimationSpeed = 'slow' | 'normal' | 'fast';

export interface PhaseTiming {
  cursorEnterMs: number;
  openChromeMs: number;
  focusSearchMs: number;
  charBaseMs: number;
  charJitterMs: number;
  spacePauseMs: number;
  submitPulseMs: number;
  doneHoldMs: number;
}

export const ANIMATION_TIMINGS: Record<AnimationSpeed, PhaseTiming> = {
  slow: {
    cursorEnterMs: 420,
    openChromeMs: 650,
    focusSearchMs: 520,
    charBaseMs: 95,
    charJitterMs: 35,
    spacePauseMs: 90,
    submitPulseMs: 650,
    doneHoldMs: 5500,
  },
  normal: {
    cursorEnterMs: 280,
    openChromeMs: 480,
    focusSearchMs: 360,
    charBaseMs: 62,
    charJitterMs: 25,
    spacePauseMs: 55,
    submitPulseMs: 480,
    doneHoldMs: 4000,
  },
  fast: {
    cursorEnterMs: 140,
    openChromeMs: 260,
    focusSearchMs: 180,
    charBaseMs: 25,
    charJitterMs: 10,
    spacePauseMs: 20,
    submitPulseMs: 240,
    doneHoldMs: 2600,
  },
};
