# Changelog

Changes that matter to people who use the SDK. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [semantic versioning](https://semver.org).

## Unreleased

### Added

- `createRecognitionAdapter` validates external recognition and birthday feeds with caller-supplied schemas. See the [adapter guide](docs/recognition.md).

- The SDK is open source under the [MIT license](LICENSE).
- The package builds itself when you install it from GitHub.
- Guides in [`docs`](docs), a contributing guide, a security policy and a code of conduct.

### Changed

- The package now states that it needs Node.js 20.18.1 or later, which its HTML parser already required.

## 0.1.0 - 2026-12-13

First version.

### Added

- Password and master-token sign-in, token refresh, a background keepalive, and token stores for memory, files and the macOS Keychain.
- Modules for the dashboard, Members, slips, search, Visitors, social features, the older site, reports and the public Chapter finder.
- All 24 Chapter reports and 6 personal reports, with XLS export and integrity checks for the PALMS summary.
- Response validation with Zod, and a read-only default that blocks writes.
- A live check against BNI Connect, and a weekly workflow that opens an issue when something changes.
