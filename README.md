# Bergflix Frontend

[![Build](https://github.com/Bergflix-Remake/frontend/actions/workflows/build.yml/badge.svg?branch=rewrite)](https://github.com/Bergflix-Remake/frontend/actions/workflows/build.yml)

## Bergflix is back!

⌛ After being discontinued on the 28th July 2021, Bergflix is back with a new website and a new API. We are currently just two people instead of the 8 that worked on the original project, but oh well. \
We decided to start completely from scratch, with a brand new tech stack and design.

The project is generally considered completed, without any major updates happening. Still, feel free to submit pull requests, we'll happily review and merge them :).

## Developement

👥 Clone the repository:

```bash
git clone https://github.com/Bergflix-Remake/frontend.git
```

🔽 Download and install the dependencies (Node 22+)

```bash
npm ci
```

💹 Start local development server

```bash
cp .env.example .env.local   # point at your local Strapi 5 instance
npm run dev
```

### Strapi 5 configuration

The frontend talks to native Strapi 5 responses (flattened documents,
`documentId`, absolute media URLs). Configure the public build-time values in
`.env.local`:

```bash
VITE_API_URL=http://127.0.0.1:1337
VITE_MEDIA_URL=http://127.0.0.1:1337
VITE_CDN_URL=https://cdn.bergflix.de
VITE_MEILISEARCH_HOST=http://127.0.0.1:7700
VITE_MEILISEARCH_API_KEY=<search-only key>
VITE_MEILISEARCH_INDEX=video
```

Old `/watch/<numericId>` and `/details/<numericId>` links keep working: the page
resolves the numeric id through the REST filter and replaces the URL with the
canonical `documentId` route.

For the Home collection order, see
[Reihenfolge der Sammlungen](docs/collection-order.md).

#### Series seasons

Add an optional integer field `season` (minimum `1`, no default) to the Strapi
`Video` content type. Both `/api/series` and `/api/videos` must expose it on
published videos, including videos populated through `series.videos`. The
frontend uses the existing `Video.series` / `Serie.videos` relations; no new
content type or API endpoint is required.

Existing data needs no migration to keep working. To enable the selector for
a series, set `season` on its videos using the actual season numbers and
republish the changed videos. Keep the existing document IDs and series links.
Use consecutive `episode` numbers within each season for autoplay; numbers can
restart in each season. During a partial backfill, unassigned videos remain
available under **Ohne Staffel**. The selector appears when there is more than
one group, and autoplay stays in the season of the currently playing video.

#### Intro and outro skipping

In Strapi 5, open **Content-Type Builder → Video** (`api::video.video`).
Add these **Number → Float** fields to the Video collection type. Leave
**Required**, **Unique** and **Private** off, and leave the default empty.
Set the minimum to `0`. Keep the existing `outro_start` field and its type;
only add it as a float if your installation does not already have it.

- `intro_start`: intro start in seconds from the beginning of the embedded
  YouTube video; `0` is valid.
- `intro_end`: first second to play after skipping, strictly greater than
  `intro_start` and before the end of the video.
- `outro_start`: first second of the credits, greater than `0` and before
  the end of the video. Only enter a value when all remaining footage can
  be skipped. This ends playback and uses the existing next-episode or
  end-screen behavior. When both segments are present, set
  `intro_end <= outro_start`.

If Video uses i18n, match the localization setting of `youtube_url` for new
timing fields and leave the existing `outro_start` setting unchanged. Set the
timings per Video document (per locale for localized fields), then publish the
document. For example, a 120-second cut could
return the following fields in the flattened `data` object from
`GET /api/videos/<documentId>`:

```json
{
  "intro_start": 3.5,
  "intro_end": 24,
  "outro_start": 112
}
```

These are scalar fields: they need no `populate` or new endpoint. Keep the
existing Video read permissions and verify that the fields appear on the
published response with the same permissions the frontend uses.

For rollout, deploy the optional schema fields without changing existing
`outro_start` values. No bulk data migration is needed. Leave both intro
fields empty on existing entries and backfill them against the matching cut
as needed. Keep `outro_start` empty (or leave existing `0` values as-is) when
there is no skippable outro. The frontend can ship first: absent, null, or
invalid timings disable only the affected skip action; overlapping values
disable the intro and preserve the valid outro. External videos do not get
skip controls.

During a valid segment, the manual button appears below the native YouTube
player, outside its fullscreen view. The “Intro und Abspann automatisch
überspringen” checkbox opts in to skipping during playback. The choice is
stored per browser and site in `bergflix.autoSkip`; existing users start with
it unchecked. Skipping the outro advances to the next episode in the current
season when one is available.

*When starting the server, or reloading the page without cache, it will take a while to load. This is normal and expected. Loading times will be faster on the live production version.*

🔨 Check, test and build the project before submitting a PR

```bash
npm run lint
npm run typecheck
npm run build
npm run test:e2e     # needs a running frontend + CMS + Meilisearch
```

## Contributing

🔧 Check [CONTRIBUTING.md](/CONTRIBUTING.md) for more information.
