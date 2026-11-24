# PlanetaryXR sky observation verification

## Publication — 24 November 2026

Implementation commit `2244a841c0d068aa686344e438b1a6ed37fcd466` was pushed to GitHub `main`. The Vercel publication was checked with real HTTPS requests: **28/28 changed runtime files returned HTTP 200 and matched the local committed source**, including `sky.html`, its catalogue, styles and modules, and the Moon/Solar System entry points. [Publication responses](qa-sky-review-2026-11-24/publication-results.json). [Published sky chart](https://planetaryxr-atlas.vercel.app/sky.html).

## Independent pre-push review — 24 November 2026

The existing server at `http://127.0.0.1:3010` was reused. The implementation and local changes were reviewed, and the following checks were rerun before publication:

| Check | Observed result |
| --- | --- |
| `npm test` | **85 passed, 0 failed**. |
| `npm run check` | **223/223 passed**. |
| General browser harness, opened through the browser-control tool | **600 passed, 1 section failed**: the existing synthetic Mercury-marker recognition timeout. This was retained as a failure, not marked as passing. |
| Moon browser harness, opened through the browser-control tool | **105 passed, 0 failed**, with no uncaught browser errors or HTTP 4xx/5xx resources. Camera, location and sensor inputs in this harness are simulated. |
| Independent sky UI review | City selection; Polaris, Venus and HIP search; keyboard selection; all three observation activities; one-hour Moon comparison; evening preview; manual coordinates; latitude and date limits; chart layers and zoom/reset; mobile menu and Escape focus; Moon ↔ sky handoff. |
| Layout | 320, 390, 768 and 1440 px viewport settings. Actual content widths were 305, 375, 753 and 1425 px after the scrollbar. No horizontal overflow, clipped visible text, buttons smaller than 44×44 px, or overlap between the chart and details panel. |
| Stored JPL regression fixtures recomputed | All 45 samples checked. Maximum azimuth difference **0.0043933792°**, altitude **0.0040683307°**. This reuses the existing reference samples and is not a fresh Horizons query. |

The explicit handoff check used the built-in Almaty preset at `2026-11-24 21:00 Asia/Almaty`. The one-hour activity advanced to 22:00; the Moon page and return link retained the observer, instant and Moon altitude of 62.7°. Both URLs carried only route/context flags, with no coordinates. Invalid latitude 91° and stepping beyond 2100 produced Kazakh error messages. Manual 0°/0° coordinates with a blank elevation applied 0 m successfully. No real location or camera permission was requested by the reviewer.

The previous **57-check `test:sky:browser` run** and WebGL-disabled Chromium evidence below remain the implementation's earlier results. They were not rerun through a separate headless/CDP process in this independent review. Passing Node integration tests exercise the actual DOM control handlers with a simulated WebGL startup failure; the general browser harness exercised the normal 3D view again. The earlier script's [original results](qa-sky-review-2026-11-24/implementation-results.json) are archived separately.

Evidence: [Node](qa-sky-review-2026-11-24/node-results.txt), [integrity](qa-sky-review-2026-11-24/integrity-results.txt), [atlas](qa-sky-review-2026-11-24/atlas-results.txt), [Moon](qa-sky-review-2026-11-24/moon-results.txt), [resources](qa-sky-review-2026-11-24/atlas-resources.json), [layouts](qa-sky-review-2026-11-24/layouts.json), [desktop](qa-sky-review-2026-11-24/sky-desktop.jpg), [mobile](qa-sky-review-2026-11-24/sky-mobile.jpg).

Physical GPS, compass, camera alignment, printed-marker AR and immersive VR remain device checks. The original learning/quiz route stays removed; the newly requested observation activities do not write quiz scores.

## Implementation verification

Local workspace verification on 24 November 2026 with Node 24.16.0 and headless Chrome 158.0.8127.36.

## Repository audit

The checkout was on `main` with existing edits to the atlas, AR/VR, documentation and tests. The application serves static HTML and route-specific ES modules through `js/boot.js`. Browser dependencies are vendored and there are no runtime npm dependencies. No Vercel override or rewrite configuration was present in the checkout.

The existing Solar System route had animated orbits and an ordered 3D mode. Individual models, comparisons, camera-based marker AR, WebXR and the Moon's map, daily path and camera guidance were already implemented. The baseline WebGL startup exception called `ui.dispose()`. With Chrome launched using `--disable-webgl`, all eight baseline planet buttons and the ordered-view toggle were disabled. The updated page kept all eight selections, the ordered 2D diagram and individual links available in the same browser configuration.

The active learning and quiz route had already been removed in commit `56efa5e`. The three observation exercises run on the new map. The browser suites verify preservation of legacy `planetaryxr.learning.v1` data.

## Commands and results

| Command | Baseline | After implementation |
| --- | --- | --- |
| `npm ci --offline` | Successful | — |
| `npm test` | 79 passed, 0 failed | 85 passed, 0 failed |
| `npm run check` | 198 passed, 0 failed | 223 passed, 0 failed |
| `npm start` | Started the normal local server on port 3000 | `npm start -- --port 3010` served the new pages for Chromium |
| `npm run test:browser` | General suite 600 passed, 1 section failed. Moon suite 105 passed, 0 failed. | Same counts. All 23 scripted WebGL, mouse/touch and layout checks passed before the general suite failure was reported. |
| `node tmp/reproduce-solar-webgl-baseline.mjs` | With WebGL disabled, 0 of 8 planet buttons usable and “Реті” disabled | — |
| `$env:PLANETARYXR_URL='http://127.0.0.1:3010'; npm run test:sky:browser` | — | 57 passed, 0 failed. All 214 HTTP responses were 200 and no uncaught browser exceptions were recorded. |
| `git diff --check` | — | Passed |

The general browser suite timed out while waiting for AR.js to detect the synthetic Mercury marker both before and after the change. Chromium initially failed to launch in the sandbox due to Crashpad, then ran with an isolated test profile outside the sandbox.

The dedicated browser run covers direct routes, observer changes, geolocation denial followed by manual entry, local-time validation, aliases, keyboard focus and selection, pointer and touch gestures, reduced motion, playback across midnight, the evening panel, private Moon handoff, legacy quiz data, WebGL-enabled 3D and WebGL-disabled 2D. It checks the 320, 390, 768, 961, 1024 and 1440 px widths and loads the individual atlas, comparison, AR, VR and guide entry points. Screenshots and request logs are in `tmp/qa-sky/`. Physical camera, GPS, compass, printed markers and an immersive VR headset were outside the local browser tests.

## Astronomy reference

The 45 fixed NASA/JPL Horizons samples contain five observations each for the Sun, Moon and seven planets. The observer is Almaty (43.2389° N, 76.8897° E, elevation 800 m). Horizons quantity 4 gives airless apparent azimuth and elevation at an Earth geodetic topocenter. The comparison uses UT as UTC and excludes reference altitudes beyond ±80° to avoid unstable azimuth near the zenith and nadir.

Maximum absolute differences were 0.004393379° in azimuth and 0.004068331° in altitude. The fixture allows 0.03° and 0.02°, respectively, for these fixed cases. The margin covers differences in model ephemerides, Earth orientation and the UT/UTC approximation. The fixture includes each request URL, observer settings, expected coordinates and measured differences. Node tests use the stored values offline. [Horizons manual](https://ssd.jpl.nasa.gov/horizons/manual.html) · [Regression fixture](../tests/fixtures/sky-horizons.json).

## Changed files for this task

- Sky route and chart — `sky.html`, `css/sky.css`, `assets/sky-catalog.js`, `js/sky-app.js`, `js/sky-objects.js`, `js/sky-renderer.js`, `js/sky-time.js`.
- Shared observation and Moon handoff — `js/observer-astronomy.js`, `js/observation-session.js`, `js/moon-astronomy.js`, `js/moon-location.js`, `js/moon-time.js`, `js/moon-app.js`, `moon.html`.
- Navigation and atlas — `index.html`, `js/boot.js`, `js/common.js`, `solar.html`, `css/solar.css`, `js/solar-app.js`, `js/solar-controls.js`, `js/explore.js`.
- Tests and commands — `package.json`, `scripts/test-sky-browser.mjs`, `tests/cdp-client.mjs`, `tests/sky.test.mjs`, `tests/fixtures/sky-horizons.json`, `tests/server.test.mjs`, `tests/ui.test.mjs`, `tests/webgl-ui.test.mjs`.
- Documentation — `README.md`, `guide.html`, `docs/SKY-VERIFICATION.md`.
