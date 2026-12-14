# co-look

desktop web app for cyclists who record rides with a handlebar lidar + camera unit, review and tag the moments the unit fired, and turn shared hazards into formal reports to boston city offices. harvard gsd mde studio project. desktop first (1440 reference); mobile later.

## read first, in this order

1. `docs/brief.md`: the product brief. the amendments at its top override the body.
2. `docs/design-system.md`: tokens, type, map, markers, copy rules, the "never" list.
3. `docs/build-plan.md`: phases and acceptance criteria. work one phase at a time.
4. `docs/data-contract.md`: the ride, event, hazard and report shapes shared with the bike unit.

when sources conflict: brief amendments > design-system.md > brief body > the reference implementation.

## the reference implementation

`design/reference/` is a working prototype of every component, exported from the co-look design system (claude.ai artifact). it is plain js with `React.createElement`, global `window.CoLook`, sample data inlined. open `design/reference/lab/index.html` in a browser to see each component and the composed rides screen running.

- port it, don't copy it: rewrite each component as typed tsx in `src/components/`, keep its props, class names and visual output, split the 1,000-line file into one file per component.
- `design/reference/bundle.css` is the stylesheet to port. keep the `cl-` class names unless there is a reason not to.
- `design/reference/sample-data.json` holds the sample city plate and one sample ride. treat it as a fixture.
- `design/reference/gen-city.mjs` generated that plate. the plate is a drawn schematic of back bay, not survey data. phase 3 replaces it with real footprints.

## stack

- vite + react 18 + typescript, react-router for `rides`, `reports`, `news`.
- plain css. import `design/tokens.css` once at the root; every colour, space and type size is a css variable from it. no tailwind, no css-in-js, no component library (mui, shadcn, chakra): their defaults (radius, shadows, grays, icons) break the brand.
- the map is a custom svg renderer (the `MapPlate` port), not mapbox/maplibre/leaflet tiles.
- playwright for screenshot checks. vitest for data utilities.
- theme: `data-theme="light"` (light plate, default) or `data-theme="dark"` on `<html>` or any subtree.

## hard rules (each is a defect; `npm run check:brand` catches most)

- six colours only: #1d1d44 #373377 #4c5aa2 #597ac1 #8bcbf6 #f6fcfe, always through token variables. no other hex, rgb, hsl or named colour, no opacity tricks.
- arial only (`var(--font-sans)`), bold and regular only, small sizes (9 to 18px; 24px once on the stats screen). no italics anywhere.
- lowercase ui copy, including the first word of sentences. no em dashes or double hyphens in copy. no emoji, no exclamation marks.
- no borders on containers, no dividers, no cards, no shadows, no blur, no translucency. border-radius is 0 everywhere except circular map markers.
- no gradients as backgrounds. the six-stop ramp appears only as map data (speed along the route, hazard density).
- every action is a bold lowercase text link. the only filled button is "send".
- no icons as ui, no toggle switches, chips, pills, badges, tabs, dropdown chrome, spinners or skeletons.
- severity and type by size, weight, shape and position on the ramp, never by hue.
- privacy: never render another rider's route, footage or identity. counts only.

## how to work

- start each phase in plan mode; list the files you will create and the screens you will check.
- after any ui change: run `npm run check:brand`, then take playwright screenshots at 1440x900 in both plates and look at them before saying a phase is done. compare against the matching page in `design/reference/lab/`.
- copy is part of the design: reuse the strings in `docs/design-system.md` and the brief verbatim.
- never invent statistics, sources or city data. the stats copy lives in `docs/brief.md` section 1.1 with sources; the sample rides, hazards and reports are fixtures and must be labelled as such anywhere a city recipient could see them.
- keep `design/` and `docs/` read-only unless asked; propose changes to them in your summary instead.
- images live in `public/imagery/`; see `docs/design-system.md` (imagery) for where each belongs.
