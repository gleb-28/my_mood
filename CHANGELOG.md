# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.3] - 2027-01-01

### Added

- feedback and security contact emails in the README (`hi@mymood.dev` and `safety@mymood.dev`).

### Changed

- consolidated the Settings mobile responsive rules into one media query and widened the narrow-screen breakpoint from `400px` to `420px`, keeping the component style under the Angular style budget.

### Fixed

- in-app version now reports `1.0.3`, so the post-update toast shows the correct version after updating from an earlier release.

## [1.0.2] - 2026-12-31

### Added

- public free frontend-only instance at [mymood.dev](https://mymood.dev), hosted on Cloudflare Workers, with PWA install instructions, local data storage notes and backup recommendations; self-hosted full-stack setup remains available and recommended for sync or server-side storage.
- Cloudflare Workers static-assets configuration, response headers/caching rules for hashed assets and PWA runtime files, and CI deployment for production (`main`) and dev (`dev`) Workers.
- project-directory file logging for Docker Compose deployments with a unified frontend/backend `timestamp LEVEL service message` format in `./logs/app.log`, controlled by `LOG_TO_FILE` (disabled by default) and `LOG_LEVEL` (`info` or `debug`).
- donation link in Settings → About → Open Source.
- `SECURITY.md` with private vulnerability reporting instructions (`safety@mymood.dev`).
- reverse proxy documentation with Caddy and Nginx examples, and clarified usage of the optional machine-to-machine SSH deploy script.

### Changed

- visible app name from `my mood` to `my_mood` across the UI, page title and PWA manifest.
- renamed the frontend-only Compose file to `docker-compose.frontend-only.yaml` and updated all references, Makefile targets and deploy scripts.
- polished Compose files and `.env.example`; Docker `json-file` logging is disabled and file logging is disabled by default.
- backend request logging now uses the unified info/debug format, while frontend logging suppresses static-asset requests and verbose notices at info level.
- day strips now zero-pad single-digit days (`5` → `05`) with consistent dot widths.
- release workflow now uses `CHANGELOG.md` sections for release notes and supports refreshing existing releases via manual dispatch.
- updated history graph screenshot.

### Fixed

- edit log and day entry modal now reload the latest entry state when entering edit mode.
- built-in scale tracker toggles now report `enabled` / `disabled` instead of `added` / `deleted`.

## [1.0.1] - 2026-12-28

### Added

- toast notification confirming the app was updated to the new version, shown after the PWA reloads into the updated build.
- in-app version now comes from a shared constant and displays `1.0.1` in Settings.
- mood-colored history graphs: mood graph dots use each entry's mood color and the line and area use a matching horizontal SVG gradient.

### Changed

- Chartist graphs now clean up their chart instances, event listeners and generated SVG gradients on teardown.
- service and component constants moved into dedicated `*.constants.ts` modules; shared mood scores live in `MOOD_SCORES`.

## [1.0.0] - 2026-12-27

Initial public release of my_mood.

### Added

- mobile-first, local-first mood tracking PWA built with Angular 22 and IndexedDB.
- one mood entry per day with 1–5 mood scale, note, built-in "stress" and
  "energy" scale trackers, custom scale trackers, check-ins, and grouped tags.
- history views for week, month and year with route-based periods and a period
  picker: mood-dot calendar, year mood heatmap (weeks and months layouts), mood
  counts, mood and metric graphs, monthly/weekday mood averages, check-in and
  tag statistics, and a paginated entry log.
- light and dark themes, installable offline PWA support, update banner, loading
  states and page transitions.
- JSON backup export/import, CSV export, and Daylio CSV import.
- optional self-hosted Go sync backend (Gin, GORM, pure-Go SQLite) with
  last-write-wins merging, soft-delete tombstones, clear markers and an
  incremental revision cursor.
- token login gate for full-stack deployments and a frontend-only build option
  without auth or sync.
- Docker Compose full-stack and frontend-only deployments using published GHCR
  images (with `IMAGE_TAG` pinning), Nginx reverse proxy, and a VPS deploy script
  that pulls images and preserves server SQLite data.
- GitHub release workflow that builds multi-arch images for `v*` tags, pushes
  them to GHCR, and creates the GitHub release.
- documentation for architecture, data model, frontend, backend and deployment.
- MIT license.

[1.0.3]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.3
[1.0.2]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.2
[1.0.1]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.1
[1.0.0]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.0
