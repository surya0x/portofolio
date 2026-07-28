# surya — portfolio

A portfolio set as a printed technical document. Astro (static) + TypeScript + GSAP.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # astro check && astro build  ->  dist/
npm run preview  # serve the built dist/
npm run fonts    # re-subset the woff2 files (needs python + fonttools)
```

Deploy: any static host. Build `npm run build`, output `dist`.
Set the real origin in `astro.config.mjs` (`SITE`) — it feeds canonical and `og:url`.

## The brief this answers

Two earlier passes were rejected, and both rejections were right:

1. **Dark navy + cyan/violet neon** — Tailwind's stock palette on near-black,
   with gradient text and glows. The statistical mean of every AI-generated
   portfolio.
2. **Off-white + Geist + card grid** — better craft, but it had simply swapped
   one template for another: Geist is Vercel's typeface, and a centred hero
   over three icon cards is the Linear/Stripe house style.

So the rule now is not "be restrained", it is **have a voice**. The one already
present in the content — the shell register of `$ whoami`, `journey.log`,
`agent --status` — got promoted to the whole design.

## Voice

Two typefaces doing opposite jobs:

| | |
| --- | --- |
| **Instrument Serif** | anything that *speaks* — statement, section titles, project names, the year |
| **Geist Mono** | everything that *reports* — body copy, labels, specs, terms, metadata |

Geist Sans is deliberately gone. Structure is carried by **hairline rules and
whitespace**: there are no cards, pills, chips, badges or buttons anywhere in
the stylesheet, because a bordered rounded rectangle around every idea is what
made pass #2 read as SaaS.

```
--paper   #fcfcfc   --ink      #171614   --rule   #ddd8ce
--paper-2 #f6f4f0   --ink-body #34322e   --accent #b03f26   ← printer's red
                    --mid      #6b675f
                    --dim      #9a958c
                    --faint    #c4bfb5
```

One hue, and it is not a SaaS blue. `--accent` is reserved for what is live or
interactive: section numbers, links, the current timeline year, the shell
prompt, the wave in the wordmark.

## Structure

```
Masthead   kinetic tile wordmark + statement + spec block   (asymmetric, never centred)
Ticker     keyword strip that skews with scroll velocity
Index      01–04 table of contents — the real navigation
01 Work    four entries, sticky margin numbers
02 Practice running prose, not a capability matrix
03 Timeline the year is the display element
04 Colophon contact + what it is made of
```

The old stat tiles (`5+ / 18+ / 2`) survive as rows in the masthead spec block
— same facts, as document metadata rather than three metric cards.

## Weight

| bundle | over the wire | who downloads it |
| --- | --- | --- |
| HTML + CSS | ~7.5 KB | everyone |
| Instrument Serif + Geist Mono (subset) | ~35.5 KB | everyone |
| `main` entry | ~0.9 KB | everyone |
| `tile-field` (wordmark) | ~2.7 KB | everyone |
| `animate` (GSAP + plugins) | ~45.5 KB | only if motion is allowed |

**92 KB total, or ~47 KB** for reduced-motion visitors: `src/scripts/main.ts`
checks `prefers-reduced-motion` **before** importing anything, so that audience
gets a static wordmark and never touches GSAP.

## Motion

Typographic on purpose — no card tilts, no magnetic buttons.

- **Wordmark** (`src/scripts/tile-field.ts`) — the name rasterised to an
  offscreen canvas and sampled on a lattice; a wandering colour wave lights
  tiles as it passes, and the cursor brushes a soft blob with occasional
  sparks. GSAP-free, own rAF, tile count bounded by `CELL_BUDGET`.
- **Statement / titles** — lines and words rise out of their own masks
  (`SplitText` with `mask: "lines"`).
- **Ticker** — skews with `smoother.getVelocity()`; type reacting to the reader.
- **Index** — titles slide off their baseline and draw a rule on hover.
- **Work** — each entry's number is `position: sticky` in the margin, a chapter
  mark that rides along while you read.

## Layout

```
src/
  data/site.ts        all copy — typed; components only map over it
  layouts/Base.astro  document shell, meta, JSON-LD, ScrollSmoother rig
  components/         one per band (+ Terminal primitive)
  scripts/
    main.ts           entry; decides whether GSAP loads at all
    animate.ts        every GSAP behaviour
    tile-field.ts     the kinetic wordmark renderer
    scene.ts          UNUSED — the 3D node cloud from the previous hero,
                      kept because this project has no VCS. Delete it or
                      `git init` and then delete it.
  styles/global.css   tokens, primitives, animation gates
scripts/subset-fonts.py  regenerates public/fonts/*.woff2
```

## Accessibility & resilience

- All motion sits behind `gsap.matchMedia()`; reduced motion gets a static page.
- Animated elements start at `opacity: 0`, so two escape hatches restore them:
  the `reduced` class, and a watchdog in `Base.astro` that sets `no-gsap` if the
  bundle hasn't loaded in 4s. Both use `!important`, which beats GSAP's inline
  styles — the page can never be left blank.
- The wordmark canvas is `aria-hidden`; the name is real text via `.sr-only`.

## Not under version control

There is no `.git` here. Two design directions have already been overwritten
irreversibly. Worth fixing before the next pass:

```bash
git init && git add -A && git commit -m "portfolio"
```
