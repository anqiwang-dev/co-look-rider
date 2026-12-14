# co-look for riders

harvard gsd mde studio, fall 2026. co-look is a handlebar lidar and camera unit for cyclists, a phone app that turns what it records into reports, and a desk where the city weighs them.

this repository is **the phone app a rider uses after a ride**.

- **[open it →](https://anqiwang-dev.github.io/co-look-rider/)** (github pages, from the `gh-pages` branch). on a laptop it opens inside a device frame, with the main workflow beside it: click any step, or **watch a demo** and the live app plays itself, pressing each control.
- the other end: **[co-look for the city →](https://anqiwang-dev.github.io/co-look-city/)**. both sites share this browser’s storage, so a report sent on the rider site shows up on the city site.

## what is real and what is sample

- the three rides are real rides around putnam avenue, cambridge, recorded by the unit on nov 9 and nov 15, 2026. every camera photo on the site has faces and number plates blurred.
- other riders, their reports and names, and everything the city does are samples, made up for the studio and labelled “sample” in the app.
- what you do in the app stays in your own browser.

## authorship

co-look began as a three-person studio project (roman bellisari, wandile mthiyane, anqi wang). the unit’s hardware and the ride recordings are the team’s. both interfaces (the rider app and the city desk), the enclosure design and its renders are anqi wang’s.

## the source

`main` holds the source: vite, react 18 and typescript, plain css (`src/pl/` is the current system).

```bash
npm ci
npm run dev                  # http://localhost:5173/m (riders) and /city (the city)
npx tsc --noEmit -p . && npm run check:brand && npx vitest run
SITE=rider bash tools/mksite.sh   # builds this site (expects the ride photos in public/rides, which stay out of git)
```

