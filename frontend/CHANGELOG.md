# Changelog — frontend

## 4.2.0 — Pastel incident cards with custom illustrations

- **New `IncidentArt` component** (`src/components/IncidentArt.jsx`): two soft organic blobs behind a hand-drawn duotone pictogram for each category (water leak, traffic light, damaged road, vandalised bus shelter, overflowing bin, broken streetlight, plus a fallback pin). Pure SVG, no image files. The blob shapes are generated from the incident id, so each card has its own shape. Strokes stay the same thickness on screen at every size.
- **Category tones** (`src/lib/categoryTone.js`): one pastel palette per category (ink, card tint, two blob colours).
- **Citizen "Mes incidents"**: cards are now tall pastel cards in a grid (1 / 2 / 3 columns): number and status on top, category title, illustration (the citizen's photo sits on it like a sticker), description, priority, reports, last update and the progress steps.
- **Operator board**: Kanban cards use the same style (zone, priority ring, illustration, title, description, reports, time, duplicate flag, assignee). Drag and drop, keyboard and the "next step" button are unchanged.
- **Admin**: "Catégories en direct" cards on the dashboard, the "Les plus prioritaires" list, the categories table and the incident page header use the illustrations.
- Hover: the blobs turn slowly and the card lifts; nothing moves with `prefers-reduced-motion`.

## 4.1.0 — English, interactive 3D city

### English / Français
- **FR | EN switch** in the top bar, on the landing page and on the login and sign-up card. The choice is kept in `localStorage` (`sc_lang`) and sets `<html lang>`.
- `src/i18n/`: French stays the source text in the code; `tr('…')` returns the English from `src/i18n/en.js` (about 520 strings, keyed by the French text, `{placeholders}` supported). Status, priority, severity, role and action labels in `lib/constants.js` are translated getters. Dates, relative times and numbers follow the language (`fr-FR` / `en-GB`). Error messages (`lib/errors.js`) are translated too.
- Switching language remounts the screens; the session, the route and the server cache are kept.
- What stays as typed: citizen descriptions, comments, zone names and notification texts written by the server (rebuilt in English from their type on the notifications page). Default category names are shown in English; a category renamed by an admin keeps its name, and the edit form always edits the stored name.

### Interactive 3D city (`IsoCity`)
- Drag to pan (left, right, up, down), mouse wheel or pinch to zoom (100–500 %), double-click to zoom in, arrow keys and + / − / 0 when the city has focus.
- Clicking a pin flies the camera to it (eased, instant with reduced motion) and opens a card with category, priority, area, status and reports; where a detail exists (dashboard, operations, my incidents) the card has **Ouvrir la fiche / Open the card**.
- Zoom controls (−, zoom %, +, reset) in the corner. Pins keep a readable size while zooming. On phones the page still scrolls at 100 %; drag and pinch take over once zoomed.

## 4.0.0 — "Porcelaine": light super-app UI, live isometric city

Direction from the owner's references (light glass dashboards around a 3D city, icon rail, pins, ring gauges, ranking table). Same routes, same API, same features: only the interface changed.

### Theme
- **Light theme only.** All tokens in `src/index.css` moved to porcelain surfaces (white glass, hairline borders, lavender shadows), one violet accent (`--color-accent`), sky as a quiet second hue. Priority and status colours re-tuned to stay readable on white.
- Radii grew (cards 22–28 px), buttons are pills: `.btn-primary` (violet gradient), `.btn-soft` (white glass), `.btn-icon`. Tabs are a pill track with a raised violet active tab.
- New surfaces: `.card-xl` (elevated card, used by `<Panel hud>`), `.search-pill`, `.rail-item`, `.live-dot`, `text-gradient`.

### Live isometric city (`src/components/city/IsoCity.jsx`)
- Hand-built SVG city of Grand Tunis: porcelain towers with blue window bands, glass towers, the lake to the east, parks, two avenues with data flowing along them. Buildings rise on first paint; the city floats slowly (both off with reduced motion).
- Incidents stand on it as pins placed from their latitude and longitude, coloured by priority; high-priority open incidents pulse. Hover or focus shows a card (category, zone, status, reports). With `onSelect`, pins are buttons (Enter / Space).
- Used on the landing hero, login and sign-up, the admin dashboard ("Vue 3D en direct", pins open the incident in Opérations), the operator board (new **Ville 3D** view next to Tableau and Carte) and "Mes incidents".

### Screens
- **Shell**: left icon rail (round tiles with labels, unread badge), glass top bar with greeting, date, demo/live chip, search pill (Ctrl K) and profile; floating pill navigation on phones. The dimmed 3D map behind every page was replaced by a soft dotted canvas, so MapLibre now loads only on pages that show a real map.
- **Landing**: glass navigation pill, hero with the live city and floating widgets, four stat cards, the three steps and the lifecycle in large cards. Same texts.
- **Login / sign-up**: split screen, form on the left, the live city on the right.
- **Admin dashboard**: live 3D city, ring gauges (resolution rate, share of open incidents in high priority), "Catégories en direct" tiles, ranked zones; every previous chart and the heat map are kept.
- **Operator board**: white cards on glass columns, Ville 3D view.
- **Maps**: new light MapLibre style `porcelaine.json` (generated from `nuit-tunis.json` by `scripts/recolor-map-style.py`); markers redrawn as white plates; heat map ramp moved to violet.
- Mock photos are now light placeholders.

## 3.0.0 — "Nuit Tunis": live 3D map, Uiverse elements, hand-drawn icons

Direction taken from a Pinterest moodboard (dark 3D city dashboards, HUD frames, signage pictograms). Sources and licences in `CREDITS.md`.

### Maps
- **Leaflet and CARTO raster tiles replaced by MapLibre GL** with a custom vector style, `src/components/map/nuit-tunis.json`: ink background, 3D buildings coloured by height, glowing main roads, OpenFreeMap tiles (no API key). The style is generated by `scripts/build-map-style.py`.
- **The city is the background**:
  - landing: a full-screen interactive map that orbits slowly, with the open incidents as beacons;
  - login and sign-up: the lake and the centre turning behind the form;
  - every signed-in page: a still, dimmed map behind the content.

  The orbit pauses while the user drags, and stops with reduced motion.
- **Markers are React components** rendered through portals (`MapMarker`):
  - street-sign pins showing the category drawing, in the priority colour;
  - high-priority incidents pulse;
  - markers are focusable and work with Enter or Space.
- The admin heat map keeps deck.gl, now as a `MapboxOverlay` over the same basemap.
- **Offline**: if no tile arrives within 9 s, a small note says the positions are still exact. Without WebGL, a CSS street grid replaces the map.
- `GET /stats/public` now returns `hotspots`: open incidents for the landing map, position rounded to about 100 m, category and priority only.

### Uiverse elements (MIT)
- **Buttons**: primary "Realism" button, HUD button with corner brackets, frosted icon buttons.
- **Small parts**: 3D keycaps, glow search field, radar (page loader and GPS search), dual-ring spinner.
- **Choices**: segmented control for severity, its glow following the chosen level; tabs restyled to match.
- **Panels**: notched HUD panels with scanlines; card stack in the duplicate moment.

### Icons
- **23 original icons**, drawn for the city (cracked pipe, traffic light, pothole, vandalised bus shelter, wheelie bin, street lamp, municipal loudspeaker, radar…).
- Style: square caps, mitred joins, and one "lit" part filled at low opacity.
- They replace the generic icon pack for categories, navigation, stats and states. Chevrons, close and search stay on Lucide.

### Not verified here
- My sandbox cannot reach the tile server, so its screenshots show the map offline: markers, hexagons and panels are on a dark background.
- The real basemap was checked in a browser with network access, at Tunis centre: 3D buildings and glowing roads. Check the final pages once on your machine.

## 2.0.0 — UI/UX redesign "city at night"

The API contract is unchanged for existing routes. Three routes were **added** to the backend for the new screens (documented in `docs/api.md`):
- `POST /reports/preview` for the duplicate question before submitting;
- `GET /stats/public` for the landing page figures;
- `from` / `to` on `GET /admin/stats` for the date filter.

`POST /reports` also accepts an optional `choice: "join" | "new"`, and `GET /reports/mine` now returns a photo thumbnail.

### Phase 1 — Foundation
- **Design system in tokens only** (`src/index.css`, Tailwind v4 `@theme`):
  - dark navy surfaces, glass panels (blur, 1px border, inner glow), one cyan accent;
  - priority colours (high red, medium amber, low teal) and one colour per lifecycle state, reused by badges, map markers and charts;
  - radii, shadows, durations and easings.

  No colour is hard-coded in components.
- **Fonts**: Space Grotesk for titles and numbers, Inter for UI text, JetBrains Mono for ids. They are **self-hosted** (bundled woff2) instead of Google Fonts, which removed a render-blocking request.
- **Component kit** in the shadcn/ui style (same code pattern, on Radix primitives):
  - Button, Input/Textarea/Select/Field;
  - Dialog, Sheet, ConfirmDialog;
  - Tabs, Badge, Skeleton, Tooltip, Progress, Table;
  - Command palette (cmdk, Ctrl/Cmd + K);
  - toasts (sonner).
- **Shared components**: PriorityBadge, StatusBadge, Lifecycle, StatusTimeline, IncidentCard, StatCard (count-up), PriorityBreakdown, EmptyState, ErrorState, InlineError, skeletons, PageHeader, AppShell, DataTable, maps.
- **One API client** (`src/lib/api.js`):
  - request and response interceptors;
  - every failure becomes an `ApiError`;
  - a 401 sends you to `/login?next=<current page>`.
- **Error copy** (`src/lib/errors.js`) maps each code to a French sentence that explains the business rule:
  - 400 is shown on the exact field;
  - 403 → "Vous n'avez pas accès";
  - 404 → not-found page;
  - 409 and 422 → explanation of the rule;
  - 5xx and network errors → retry button and request id.
- **TanStack Query** for server state. It retries only network and 5xx errors, never 4xx.
- **Routes are code-split**; Leaflet and deck.gl are lazy-loaded; Motion features load after first paint (`LazyMotion`). The main bundle went from 203 KB to 140 KB gzipped.
- **Mock mode** (`npm run dev:mock`) is an in-browser API with the same routes and errors. It runs **the real business rules** imported from `backend/src/domain`: state machine, priority and duplicate detection.
- **ESLint**: react-hooks (React Compiler rules), jsx-a11y and react-refresh. `npm run lint` reports 0 errors and 0 warnings.

### Phase 2 — Citizen (mobile-first)
- **3-step report wizard with a progress indicator**:
  1. Category as large icon tiles, plus severity.
  2. Location: automatic GPS, a draggable pin, and the street address under the pin (OpenStreetMap Nominatim, cached).
  3. Photo and description.
- **Photo pipeline**:
  - drag & drop, or the camera on phones;
  - type and size checked in the browser;
  - compression to 1600 px JPEG (a 4–8 MB phone photo becomes about 300 KB);
  - real upload progress through the presigned URL (XHR), with retry and remove;
  - the upload starts while the citizen types the description.
- **Duplicate moment**:
  - before submitting, the app asks "N personnes ont déjà signalé ce problème. Rejoindre leur signalement ?";
  - the citizen's pin glides into the existing incident on the map;
  - two choices: join, or "c'est un autre problème" (which stays visible to the operator as a possible duplicate).
- **My incidents**: cards with thumbnail, status, priority and progress, filtered by En cours / Terminés / Tous, one card per incident.
- **Incident page**: photo gallery with zoom (click where you want to zoom, arrows to browse), mini-map of every report, animated vertical timeline of each status change with its timestamp, and operator comments.

### Phase 3 — Operator
- **Kanban board** with one column per state (dnd-kit):
  - only the **next** column is a valid drop target: it is highlighted and the other columns are dimmed;
  - dropping elsewhere shows a toast explaining the skipped step;
  - **keyboard moves**: Space picks a card up, ← → change column, Space drops, Escape cancels, with French screen-reader announcements; each card also has an "étape suivante" button.
- Steps that need input open a dialog: choosing an operator for Assigné, a resolution note for Résolu, a confirmation for Clôturé.
- **Optimistic update** with rollback and a toast if the server refuses; cards slide between columns (layout animation).
- **Filters**: category, priority, zone, assigned to me, search, sort by priority score or date. On mobile they collapse behind a "Filtres" button. A map view is also available.
- **Detail drawer** (deep link `?incident=ID`, also reachable from the command palette):
  - actions;
  - explainable priority bar showing each factor's points;
  - duplicates with a "Fusionner" button;
  - photos with zoom, mini-map, reports;
  - comment thread and resolution proof upload.

### Phase 4 — Admin
- **Dashboard**:
  - KPI count-up cards: total, open, resolved, mean resolution time;
  - **deck.gl hexagon map** over dark CARTO tiles, lazy-loaded: density in one cyan hue (sequential), open high-priority incidents as red dots;
  - trend line with crosshair and tooltip, priority bars, category donut, zone bars, top priorities;
  - date range: 7 / 30 / 90 days / all / custom dates.
- **Categorical palette validated** for colour-blind separation and contrast on the dark surface with the dataviz validator. Each category keeps its colour whatever the filter.
- **Users and categories** use TanStack Table: search, sortable columns (`aria-sort`), pagination, inline category edit (Enter saves, Escape cancels), confirmation dialog before deactivating, and an **undo** button in the toast.

### Phase 5 — Landing and polish
- **Landing page**:
  - aurora background and a night map of the city where incident markers light up one by one;
  - tagline, two CTAs ("Signaler un incident" / "Espace opérateur");
  - count-up figures from `GET /stats/public`;
  - "Comment ça marche" and the 6-step lifecycle.

  The effects are **pure CSS** (compositor only), so the hero text paints immediately.
- **Motion rules** (`src/lib/motion.js`):
  - 160 ms for press and hover, 240 ms for panels, 500 ms maximum for entrances;
  - ease-out to enter, ease-in to leave, springs for cards;
  - 30–50 ms stagger, page transitions;
  - everything respects `prefers-reduced-motion` (fade only, or no animation).
- **Accessibility**:
  - skip link, visible focus rings, focus trap in dialogs and drawers;
  - labels on every field, `aria-live` for upload and GPS status;
  - hidden data tables behind every chart;
  - no horizontal scroll at 360–390 px.
- **Lighthouse** (production build, my sandbox):

  | Page | Performance | Accessibility | Best practices |
  |---|---|---|---|
  | `/login` | 97–100 | 100 | 100 |
  | `/inscription` | 98 | 100 | 100 |
  | `/` | 76–100 (see below) | 100 | 100 |

- Screenshots of every main screen on desktop (1440 px) and mobile (390 px) are in `docs/screenshots/`.

### Choices that differ from the brief
- **JavaScript, not TypeScript**: the project was JavaScript, and the brief said "TypeScript strict *if the project uses TS*".
- **Mock adapter instead of MSW**: no service worker to ship or register, and the mock reuses the real backend rules.
- **CSS aurora instead of the WebGL React Bits component**: same look, and it keeps Lighthouse high on phones.
- **shadcn-style components written by hand on Radix**: the shadcn CLI needs its online registry. The code follows the same patterns (cva variants, Radix primitives, `cn` helper).

### Not done or not verified
- **Map tiles and the address lookup could not be loaded in my sandbox** (network blocked). Maps, markers and hexagons render, but I could not see the basemap imagery or Nominatim results myself. Check them once on your machine.
- **Landing Lighthouse varies between 76 and 100** in my sandbox, because headless Chrome stalls on blocked Google background calls. Re-measure on the S3 deployment.
- **Undo** exists only where an action is reversible (deactivating a user or a category). Status changes cannot be undone, by design of the lifecycle.
- **No automated frontend test suite.** Flows were checked with scripted browser runs: the wizard with the duplicate join, mouse drag, an illegal skip, a keyboard move, assignment, admin edits, undo, the 401 redirect and the 403 page. They passed both in mock mode and against the real local backend.
- **The deck.gl chunk is about 300 KB gzipped**: loaded only on the admin dashboard, after the rest of the page.
