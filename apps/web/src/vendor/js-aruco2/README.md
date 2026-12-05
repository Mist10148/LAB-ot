# Vendored: js-aruco2 (detector only)

|          |                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Upstream | [js-aruco2](https://github.com/damianofalcioni/js-aruco2) 2.0.0 (npm), by Damiano Falcioni, based on js-aruco by Juan Mellado |
| Files    | `aruco.js`, `cv.js` (marker dictionary, detector and the image routines it needs)                                             |
| Licence  | MIT (see `LICENSE.txt`, which also carries the ArUco and OpenCV notices the code is derived from)                             |
| Used by  | Paper Mode sheet rendering and scanning (`src/features/paper/`)                                                               |

## Why vendored

The npm package is a classic script that publishes itself through `this.AR` and `require('./cv')`. Vitest (Node) loads it, but the Vite 8 production bundler does not see any export and the build fails (`"default" is not exported`). Copying the two needed files as ES modules avoids a build workaround and keeps `package.json` unchanged.

## Changes from upstream

Only the module wrapper changed, marked with `// LAB-ot: ES module adaptation`:

- `cv.js`: `var CV = CV || {}; this.CV = CV;` became `var CV = {};`, plus `export { CV };` at the end.
- `aruco.js`: `var CV = this.CV || require('./cv').CV; this.AR = AR;` became `import { CV } from './cv.js';`, plus `export { AR };` at the end.

Upstream SHA-256 before the edit: `aruco.js` 5fbd6344b8152de381cbe2ff64aa9c285999f15e8492cb092027542fe11d7d54, `cv.js` 1cb9e470388b32fbd132dc74d16ade42703126b805b044985418039b9ea8182b.

## Not included

The package's pose-estimation files (`posit1.js`, `posit2.js`, `svd.js`) and the extra dictionary files are not copied. `posit2.js` is the part based on AForge.NET, whose LGPL-3.0 text appears in the upstream licence file; none of that code is bundled here.
