# Dorothy & Cecilia Memorial Foundation — React rebuild

A React + Vite recreation of the homepage at <https://dorothyandceciliamf.org/>,
replacing the original WordPress + Elementor + LiteSpeed + jQuery stack.

## Run

```bash
npm install
npm run dev      # dev server
npm run build    # production build into dist/
npm run preview  # serve the built output
```

## Bundle size

| File | Raw | Gzipped |
|------|-----|---------|
| JS   | 176 kB | **55 kB** |
| CSS  | 16 kB  | **3.9 kB** |
| HTML | 0.9 kB | 0.5 kB |

React and ReactDOM are most of the JS. Icons come from `lucide-react`, which is
tree-shaken — only the ~20 icons actually imported end up in the bundle.

## Layout

```
index.html              Vite entry
vite.config.js
public/
  img/                  20 photos from the original site
  fonts/                Poppins 400/500/600/700, latin subset, self-hosted
src/
  main.jsx              mounts <App>
  App.jsx               section order
  styles.css            all styling, one file
  hooks.js              useReveal, useCountUp, useInterval
  data/content.js       every string and image path
  components/
    Chrome.jsx          TopBar, Header, Footer, ToTop
    Sections.jsx        the ten page sections
```

Copy lives in `data/content.js`, so components stay layout-only — edit text
there, not in JSX.

## Design tokens

Read off the live site's computed styles rather than eyeballed:

| Token | Value | Used for |
|-------|-------|----------|
| `--navy` | `#000435` | headings, team cards, footer, overlays |
| `--crimson` | `#A0023B` | buttons, eyebrows, icon circles, contact panel |
| `--gold` | `#FFA809` | hero eyebrow, team roles, footer accents |
| `--amber` | `#F9B524` | testimonial stars |
| `--pill` | `#FFD974` | testimonial author pills |

Container is 1140px. Type is Poppins throughout. **Buttons have square corners**
(`border-radius: 0`) — confirmed from the original's computed styles.

## Sections

Hero (6-image slideshow) · focus panel · about · projects carousel ·
focus areas · team · help band · testimonials · blog · contact · footer.

Behaviour is plain React — no animation or carousel library. The projects
carousel shows 3/2/1 cards by breakpoint and disables its arrows at the ends.
`prefers-reduced-motion` turns off the slideshow, reveals and count-up.

## Known gaps

- **The contact form has no backend.** It validates, then tells the visitor to
  email instead of pretending the message was sent. Wire it to a real endpoint
  before production.
- **Homepage only.** Nav links resolve to on-page anchors or `#` placeholders;
  About, Our Team, Projects, Blog, Ambassador Network and Contact have no pages.
- **Social links are placeholders** — the original's handles were not published
  in its markup.
- **"Read more" / "Meet the full team" / project arrows** are inert; there are no
  detail pages to link to.
- Project excerpts are written out cleanly here. The live site renders a literal
  `<p>` before each one (an escaping bug in its template) — not reproduced.
- Icons are `lucide-react`, chosen to read as close as possible to the original's
  Elementor icon set rather than to match it glyph-for-glyph.
