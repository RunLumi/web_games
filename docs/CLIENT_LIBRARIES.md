# Client-side libraries

## Game work

None of the pinned dependencies is a game engine, and most first-wave games need none. Start with the platform: DOM and SVG for boards, cards and grids; Canvas 2D for motion; Pointer Events for input; Web Audio for sound. Reach for a library only when a specific game needs it, import it only in that game, and record its initial transfer cost.

| Need | Use first | Add only when needed |
| --- | --- | --- |
| Game state in a link | `fflate` (installed): deflate plus base64url in `src/lib/game/link-state.ts` | Do not add `lz-string` to do the same job. |
| Sound effects and music | Web Audio directly; `tone` (installed) for scheduled music or rhythm games | Lazy-load after the first user gesture. |
| Drag, sort and stack puzzles | Pointer Events; `@dnd-kit` (installed) only for list-style reordering | It is built for UI lists, not free movement on a board. |
| Canvas scenes with many objects | Canvas 2D; `konva` (installed) for interactive shapes | A sprite or WebGL engine (for example PixiJS or Phaser) is not installed. Justify it per game with a measured need and keep it out of shared code. |
| Physics (merge drops, flicks, golf) | Small hand-written integrators for simple arcs and bounces | A physics library (for example Matter.js or Planck.js) is not installed. Add it per game and measure it. |
| Word lists and dictionaries | Original or permissively licensed lists stored under the game's `content/` | Record source and licence. Never scrape a list whose licence forbids redistribution. Bound list size and load it on demand. |
| Computer opponents | Pure search in `ai.ts` with a time or node budget | Move to a worker (optionally via `comlink`) when a move can block input for more than about 50 ms. |
| Portal SDKs | `src/lib/game/platform.ts` adapter, no-op by default | SDKs are added only to portal builds, never to `runlumi.app/webgames`. |

## Inherited from web_apps

These dependencies were pinned for utility tools. Installing them does not activate an engine, add a route, create translations, or improve the current apps. The existing JSON-to-CSV worker and English/Vietnamese routing remain in use until the inherited tools are removed. Many of these packages, such as the PDF, FFmpeg, DuckDB and model runtimes, serve no planned game. Prune them from `package.json` in roadmap phase 0, and compare clean-install and build times before and after. Add and validate each integration when a real game requires it.

| Engine | Intended use | Integration boundary |
| --- | --- | --- |
| `pdf-lib` | Create and modify PDFs | Load on the PDF tool only; check encryption, file size and library limits. Visual overlays alone are not secure redaction. |
| `pdfjs-dist` | Render and extract PDF content | Self-host its version-matched worker and lazy-load it on PDF routes. Bound page count and rendering resources. |
| `@jsquash/webp`, `avif`, `oxipng`, `resize` | Image encoding and resizing | Load only the required codec and WASM on demand in a worker; test decoding support, dimensions and memory. |
| `@ffmpeg/ffmpeg`, `@ffmpeg/core` | Audio/video processing | Self-host the matching core and WASM; load after user action. Measure download, memory and cancellation on target devices. Check licenses and Cloudflare asset limits. Multi-threading has additional isolation requirements; do not change site-wide headers without testing other apps. |
| `fflate` | ZIP creation and compression | Use specific imports in batch tools; limit input and output sizes. |
| `comlink` | Worker communication | Use when it simplifies a real worker; terminate it and handle errors and cancellation. Native workers remain appropriate. |
| `dexie`, `dexie-react-hooks` | IndexedDB-backed local-first data | Use only for explicitly disclosed persistence with export, migration, quota and deletion handling. Never access another app's data. |
| `@inlang/paraglide-js` | Compiled translation messages | Build-time dependency; migration is not enabled. First prototype static EN/VI generation and verify canonical URLs, hreflang and no cross-locale state leakage. Preserve existing routes. |
| `papaparse` | CSV parsing and serialization | Use 5.7.1 or a later patched version; bound inputs, validate errors and run expensive parsing in a worker. Preserve formula protection for headers and text, including whitespace and full-width operators. |
| `recharts` | Accessible interactive charts | Load only in chart islands, provide a usable data table and text alternative, and measure bundle and rendering costs. |

| `@codemirror/state`, `view`, `lang-json`, `@uiw/react-codemirror` | Structured code and text editing | Load the editor and only the required language support within an app. Check keyboard, mobile, screen-reader and large-document behavior. |
| `@tanstack/react-table` | Headless table interactions | Load on data-heavy routes; provide semantic headers and keyboard access. Test large datasets and RTL behavior rather than assuming either is automatic. |
| `culori` | Color conversion and contrast calculations | Import only required functions. Verify color space, gamut mapping and contrast results against independently checked examples. |
| `@zumer/snapdom` | Capture DOM as an image | Load only for export. Test fonts, privacy, cross-origin resources, large images and CSS feature coverage; avoid unintended network requests. |
| `@bwip-js/browser` | Generate barcodes and QR codes | Load for the task and validate format-specific inputs and output. Test generated symbols with independent scanners and accessibility alternatives. |
| `hash-wasm` | Checksums and other supported hashing operations | Use established APIs, bound memory and work, and prefer workers for expensive computations. Do not invent cryptographic protocols or make unsupported security claims. |
| `tone` | Audio scheduling and synthesis | Load after user action; handle browser audio permissions, cleanup and safe volume. Measure timing and accessibility on target devices. |
| `katex` | Render mathematical notation | Prefer static rendering when possible. Keep untrusted input in safe mode, limit macros and expansion, and self-host required CSS and fonts. |
| `@duckdb/duckdb-wasm` | Analyze local tabular data | Load only on relevant routes; self-host and test matched worker and WASM assets. Limit data, memory and execution, and disclose any persistent storage. |
| `@huggingface/transformers` | Run supported models in the browser | No app integration yet. Assess model provenance, licensing, download size, local hosting, caching, browser support and memory before use. Do not contact model CDNs or upload user input without an explicitly approved privacy design. |

| `konva`, `react-konva` | Interactive canvas tools | Load only on editor routes; provide keyboard-accessible alternatives, bound canvas dimensions and test image export and memory on mobile. |
| `@dnd-kit/core`, `sortable`, `utilities` | Reordering and drag-and-drop | Use only where needed. Provide keyboard operation, clear announcements and a non-drag alternative; test touch and screen readers. |
| `date-fns`, `@date-fns/tz` | Date and time-zone calculations | Import only needed functions; distinguish calendar dates from instants and test daylight-saving transitions and invalid zones. |
| `prettier` | Code and markup formatting | Existing development dependency; browser use requires standalone and matching parser plugins, lazy-loaded in the relevant tool. Run large formatting jobs in a cancellable worker. |
| `diff` | Text and structured-data comparisons | Bound input and execution time; use a worker for large comparisons and handle cancellation. Validate semantic choices for JSON and Unicode. |
| `mermaid` | Diagrams from text | The eligible pinned release is 12.x; do not assume v13 APIs or DOM-free worker rendering. Use strict security settings, sanitize untrusted output, and test rendering and accessibility. |
| `svgo` | SVG optimization | Load the browser entry only on relevant routes and bound input complexity. Optimization is not a substitute for sanitization; test output with independent renderers. |
| `exifreader` | Read image metadata | Pass local bytes, not remote URL strings; metadata is untrusted and may include location. Bound file size and never render tag text as raw HTML. |
| `heic-to` | Convert HEIC/HEIF images | Self-host matching WASM and lazy-load it; check licensing, browser support, memory and worker behavior before release. |
| `marked`, `dompurify` | Markdown rendering and HTML sanitization | Treat all input and generated HTML as untrusted. Sanitize immediately before any HTML insertion using a restrictive policy; test URLs, SVG, MathML and mutation-based XSS cases. Avoid raw HTML when text or structured components suffice. |

## Performance and maintenance

- Use direct dynamic imports at the tool or worker boundary; never import all engines in a shared layout, catalog or barrel. Static HTML must remain useful before hydration.
- A dynamic import splits code but does not guarantee a specific download size, on-demand loading time or worker isolation. Inspect production network requests and emitted assets, including workers and WASM.
- Set measured per-tool input, memory, output and processing limits. Avoid blocking the main thread for expensive work, but do not add worker/RPC overhead where measurements do not justify it.
- Preserve the no-upload policy: package workers, fonts and WASM locally, inspect network requests with private test data and avoid remote runtime CDNs.
- Review transitive vulnerabilities, licenses, bundle size, download size, build time and support status when adding or updating dependencies. Pin versions and keep the lockfile reproducible.
- Benchmarks and coverage estimates in the proposed list are hypotheses, not measurements for this project. Record before/after results on representative devices before claiming an improvement.

Papa Parse's [CVE-2026-127056](https://nvd.nist.gov/vuln/detail/CVE-2026-127056) affects versions before 5.7.1. Pinning a patched version does not remove the need to bound untrusted input.
