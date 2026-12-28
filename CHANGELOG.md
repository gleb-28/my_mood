# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

[1.0.1]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.1
[1.0.0]: https://github.com/gleb-28/my_mood/releases/tag/v1.0.0
