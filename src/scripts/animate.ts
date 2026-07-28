/**
 * Every GSAP-driven behaviour on the page.
 *
 * Loaded via dynamic import, and only when the visitor has not asked for
 * reduced motion — so that audience downloads none of this.
 *
 * All responsive/motion-conditional work goes through `gsap.matchMedia()`,
 * which reverts its own animations and inline styles when a query stops
 * matching. No manual teardown bookkeeping.
 *
 * The motion vocabulary is deliberately typographic: lines rise out of
 * masks, words stagger in, type reacts to scroll velocity. No card tilts,
 * no magnetic buttons — those belonged to the product-page version.
 */

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { SplitText } from "gsap/SplitText";

const MOTION = "(prefers-reduced-motion:no-preference)";

export function initAnimations(): void {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, SplitText);
  gsap.defaults({ ease: "expo.out" });

  const root = document.documentElement;
  const mm = gsap.matchMedia();

  /* ==================================================================== 1
     Smooth scrolling. Also the engine behind every `data-speed` layer.
     ==================================================================== */
  const smoother = ScrollSmoother.create({
    wrapper: "#smooth-wrapper",
    content: "#smooth-content",
    smooth: 1.1,
    effects: true,
    smoothTouch: false,
    normalizeScroll: true,
  });

  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      if (!id || id === "#") return;
      const target = document.querySelector<HTMLElement>(id);
      if (!target) return;
      e.preventDefault();
      smoother.scrollTo(target, true, "top 56px");
    });
  });

  /* ==================================================================== 2
     Masthead: the statement rises word by word out of its line masks.
     ==================================================================== */
  mm.add(MOTION, () => {
    const tl = gsap.timeline({ delay: 0.12 });
    tl.from(".bar-in > *", { yPercent: -120, opacity: 0, duration: 0.9, stagger: 0.06 })
      .fromTo(".statement .kin",
        { yPercent: 115, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 1.15, stagger: 0.045 }, 0.1)
      .add(() => root.classList.add("live"), "-=0.4");
    return () => root.classList.remove("live");
  });

  /* ==================================================================== 3
     Section headings — editorial line reveal, masked.
     ==================================================================== */
  mm.add(MOTION, () => {
    const splits: SplitText[] = [];
    document.querySelectorAll<HTMLElement>("h2.split").forEach((h2) => {
      const split = new SplitText(h2, { type: "lines", mask: "lines" });
      splits.push(split);
      gsap.from(split.lines, {
        yPercent: 110,
        duration: 1,
        stagger: 0.08,
        scrollTrigger: { trigger: h2, start: "top 88%", once: true },
      });
    });
    return () => splits.forEach((s) => s.revert());
  });

  /* Entry / group / year titles get the same treatment, one line each. */
  mm.add(MOTION, () => {
    const splits: SplitText[] = [];
    document.querySelectorAll<HTMLElement>(".kin-row").forEach((el) => {
      const split = new SplitText(el, { type: "lines", mask: "lines" });
      splits.push(split);
      gsap.from(split.lines, {
        yPercent: 110,
        duration: 0.9,
        stagger: 0.07,
        scrollTrigger: { trigger: el, start: "top 92%", once: true },
      });
    });
    return () => splits.forEach((s) => s.revert());
  });

  /* ==================================================================== 4
     Generic reveal for anything tagged .rv — a short rise, no 3D.
     ==================================================================== */
  mm.add(MOTION, () => {
    const items = gsap.utils.toArray<HTMLElement>(".rv");
    gsap.set(items, { opacity: 0, y: 18 });

    const triggers = ScrollTrigger.batch(items, {
      start: "top 92%",
      once: true,
      onEnter: (batch) => gsap.to(batch, {
        opacity: 1, y: 0, duration: 0.8, stagger: 0.06, overwrite: true,
      }),
    });

    return () => {
      triggers.forEach((t) => t.kill());
      gsap.set(items, { clearProps: "all" });
    };
  });

  /* ==================================================================== 5
     Ticker — a marquee that leans into the scroll.
     ==================================================================== */
  mm.add(MOTION, () => {
    const track = document.querySelector<HTMLElement>(".ticker-track");
    const ticker = document.querySelector<HTMLElement>(".ticker");
    if (!track || !ticker) return;

    const tween = gsap.to(track, { xPercent: -50, duration: 52, ease: "none", repeat: -1 });
    const setSkew = gsap.quickTo(track, "skewX", { duration: 0.5, ease: "power3" });

    ScrollTrigger.create({
      trigger: ticker,
      start: "top bottom",
      end: "bottom top",
      onUpdate: () => {
        const v = gsap.utils.clamp(-260, 260, smoother.getVelocity());
        setSkew(v / -110);
      },
    });

    return () => {
      tween.kill();
      gsap.set(track, { skewX: 0 });
    };
  });

  /* ==================================================================== 6
     Nav — active section, and hide on the way down.
     ==================================================================== */
  mm.add(MOTION, () => {
    const bar = document.querySelector<HTMLElement>(".bar");
    if (!bar) return;
    const slide = gsap.quickTo(bar, "yPercent", { duration: 0.4, ease: "power3" });
    ScrollTrigger.create({
      start: "top -160",
      end: "max",
      onUpdate: (self) => slide(self.direction === 1 && self.scroll() > 320 ? -100 : 0),
    });
    return () => gsap.set(bar, { yPercent: 0 });
  });

  document.querySelectorAll<HTMLAnchorElement>(".bar nav a").forEach((link) => {
    const section = document.querySelector<HTMLElement>(link.getAttribute("href") ?? "");
    if (!section) return;
    ScrollTrigger.create({
      trigger: section,
      start: "top 40%",
      end: "bottom 40%",
      onToggle: (self) => link.classList.toggle("on", self.isActive),
    });
  });

  /* Late layout shifts invalidate every measurement. */
  window.addEventListener("load", () => ScrollTrigger.refresh());
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => ScrollTrigger.refresh());
  }
}
