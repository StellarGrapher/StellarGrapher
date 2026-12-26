# Browser support policy

This page states which browsers Prism's explorer (`frontend/`) supports, how that support is checked, and what is out of scope. The API under `/api/*` returns data only and has no browser requirements of its own.

## Supported browsers

Prism supports the **two most recent stable major versions** of each of these, on desktop and on the latest mobile OS release:

| Browser | Platforms |
| --- | --- |
| Google Chrome | Windows, macOS, Linux, Android |
| Microsoft Edge | Windows, macOS, Linux |
| Mozilla Firefox | Windows, macOS, Linux, Android |
| Apple Safari | macOS, iOS / iPadOS |

Support is by browser version, not by device. A report that a page breaks in a supported browser version is a bug.

## Not supported

- Internet Explorer, and any browser release older than the two most recent major versions above.
- Embedding Prism in a frame. The site sends `frame-ancestors 'none'` and `X-Frame-Options: DENY`, so no browser will display it inside another page.

## How support is set

The repository does not define its own `browserslist` (no `browserslist` key in `frontend/package.json`, no `.browserslistrc`). The frontend is built with Next.js 14, so the compiled output follows Next.js 14's default browser targets. The policy above is a commitment about testing and reporting; it is not enforced by the build.

## How support is verified

- **Automated end-to-end tests** (`frontend/playwright.config.ts`, run with `npm run e2e` in `frontend/`) run in **Desktop Chrome only**. A passing run shows Chromium works; it does not by itself show that Firefox or Safari work.
- **Unit tests** (`npm test` in `frontend/`) run in Node and do not exercise a browser engine.
- Firefox, Safari, Edge, and mobile browsers have **no automated coverage** in this repository.

If you add a browser to the Playwright configuration, update the table above in the same change.

## Reporting a problem

Open an issue that names the browser, its exact version, the operating system, the page URL, and what you expected. Include the console error if there is one. Problems in an unsupported browser are closed unless they also affect a supported one.

## Related

- [README](../README.md#self-hosting) — self-hosting and the network limits that apply to every browser.
- [Troubleshooting](./troubleshooting.md) — common self-hosting issues.
