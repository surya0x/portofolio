/**
 * Entry point. Deliberately tiny.
 *
 * Its only real job is deciding whether this visitor gets the animation
 * bundle at all. Reduced-motion visitors download the ~3 kB tile-field
 * module and nothing else — GSAP never enters their network waterfall.
 */

declare global {
  interface Window {
    __gsapTimer?: number;
    __gsapFail?: () => void;
  }
}

const root = document.documentElement;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Stand down the "bundle never arrived" watchdog set in the inline head script. */
function settle() {
  if (window.__gsapTimer !== undefined) {
    clearTimeout(window.__gsapTimer);
    window.__gsapTimer = undefined;
  }
}

/**
 * The masthead wordmark is GSAP-free and handles reduced motion itself, so it
 * mounts on both paths — reduced-motion visitors still get the name, just
 * without the wave.
 */
async function mountTileField() {
  const host = document.querySelector<HTMLElement>("[data-tile-field]");
  const word = host?.dataset["word"];
  if (!host || !word) return;
  try {
    const { TileField } = await import("./tile-field");
    new TileField(host, { word }).start();
  } catch (err) {
    console.error("[porto] tile field failed", err);
  }
}

async function boot() {
  void mountTileField();

  if (reduced) {
    settle();
    return;
  }

  try {
    const { initAnimations } = await import("./animate");
    settle();
    initAnimations();
  } catch (err) {
    // Anything went wrong: reveal the page rather than leave it blank.
    console.error("[porto] animation bundle failed", err);
    root.classList.add("no-gsap");
    settle();
  }
}

void boot();

export {};
