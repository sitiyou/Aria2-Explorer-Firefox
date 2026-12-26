# AMO source submission

The toolbar preview, full manager, sidebar, download confirmation, and
notification details share a locally bundled Svelte application, and the
extension options page uses the same Svelte component library for its layout
and manager preference controls (`frontend/src/options.ts`, `Options.svelte`,
`Preferences.svelte`, and `PreferenceFields.svelte`). All readable TypeScript,
Svelte, and CSS sources are in `frontend/src/`. Option persistence, RPC profile
synchronization, and browser integration use the readable scripts under `js/`.
The manager reads the existing RPC profile format. No AngularJS or AriaNg
runtime is included.

## Rebuild

Use Python 3, Node.js 22.12 or later and npx. The first build needs access to
the npm registry. Run these commands from the extracted source directory.

```sh
python3 tools/build_frontend.py
node --test tests/*.test.mjs
python3 tools/build.py firefox
npx --yes web-ext@10.8.0 lint --source-dir build/firefox
```

`build_frontend.py` invokes npm 8.19.4 to install the exact dependencies in
`frontend/package-lock.json` with install scripts disabled. It runs
`svelte-check`, then Vite compiles and bundles both entry points
(`frontend/index.html` and `frontend/src/options.ts`) using
`frontend/vite.config.js`. The generated `index.html`, `manager.js`,
`manager.css`, `options.js`, `options.css`, `shared.js`, `shared.css`,
`text.js`, and `THIRD-PARTY.txt` replace `ui/manager/`. The build uses no Git
metadata.

`build.py firefox` creates the Firefox manifest (default name `Aria2 Explorer
(sitiyou's fork)`, Gecko ID `aria2-explorer@sitiyou`) and packages runtime files
under `build/firefox/` and in the unsigned `build/aria2e-firefox-<version>.zip`.
When preparing a release submission, run `python3 tools/source_package.py` to
produce the separate readable source archive `build/aria2e-source.zip`. It
includes the lockfiles, build scripts, license notices, and generated files for
comparison. Git metadata, installed dependencies, local build directories, test
artifacts, and archived AriaNg sources under `vendor/ariang/` are excluded.

## Third-party sources

See `frontend/package.json` and `frontend/package-lock.json` for exact versions
and npm source archives. Vite collects bundled runtime library notices (`svelte`,
`@lucide/svelte` including Feather-derived icons, and `esm-env`) in
`ui/manager/THIRD-PARTY.txt`. The upstream BSD 3-Clause license and
acknowledgements (including Mayswind's AriaNg 1.3.15 MIT notice for the RPC
profile format and parts of the translations) remain in [LICENSE](../LICENSE)
and [acknowledgment.txt](../acknowledgment.txt).

- [Svelte](https://github.com/sveltejs/svelte)
- [Lucide](https://github.com/lucide-icons/lucide)
- [esm-env](https://github.com/benmccann/esm-env)
- [Vite](https://github.com/vitejs/vite)
- [Vite plugin for Svelte](https://github.com/sveltejs/vite-plugin-svelte)
