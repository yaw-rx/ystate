# @yaw-rx/ystate-visualizer

A visualization tool for YState - generates SVG diagrams from TypeScript files that export YState machines.

---

## Overview

`@yaw-rx/ystate-visualizer` turns your YState machine definitions into human‑readable diagrams. It performs static analysis of TypeScript modules, parses the exported machine, and renders a layout‑powered SVG graph using [ElkJS](https://github.com/elkjs/elkjs). The result is a self‑contained, theme‑aware SVG that can be embedded in documentation / CI dashboards.

---

## Features

- **Static analysis** - parses TypeScript modules and validates exported machines.
- **SVG output** - generates clean, self‑contained SVG diagrams.
- **Theme support** - auto, light, or dark themes with optional transparent background.
- **CLI tool** - `ystate-visualizer` for quick diagram generation.
- **Programmatic API** - `diagramFile(entry, options)` returns `Diagram[]`.
- **ElkJS layout** - deterministic graph layout for consistent visual output.
- **Dependency‑aware** - handles cross‑module references and dependency graphs.
- **Zero build step** - no code generation or custom build scripts required.
- **TypeScript 5.x** - written in modern TypeScript for maximum safety.

---

## Installation

### Global

```bash
npm install -g @yaw-rx/ystate-visualizer
```

---

## CLI Usage

```bash
ystate-visualizer [options] <entries...>
```

#### Options
| Flag | Description |
|------|---------------|
| `-o, --out-dir <dir>` | Output directory for SVG files (default: `ystate-graphs`). |
| `-t, --theme <name>` | Theme (`auto`, `light`, `dark`; default: `auto`). |
| `--tsconfig <path>` | Path to `tsconfig.json` (default: nearest to the entry). |
| `--check` | Run `close()/validate()` on the machine and mark issues on the diagram. |
| `--strict` | Exit with code 1 if any export fails closure (implies `--check`). |
| `--transparent` | No background rectangle (SVG composites over the page). |

#### Example

```bash
ystate-visualizer -o diagrams ./example/src/foo.ts
```

---

## Programmatic API

```ts
import { diagramFile, Diagram } from '@yaw-rx/ystate-visualizer';

const diagrams: Diagram[] = await diagramFile('./example/src/foo.ts', {
  theme: 'dark',
  closure: true,
});

// If you want to write the SVGs to an output folder:
const outputDir = './diagrams';
await Promise.all(diagrams.map(async (d) => {
  const filePath = `${outputDir}/${d.exportName}.svg`;
  await fs.promises.writeFile(filePath, d.svg, 'utf-8');
}));
```

`Diagram` objects contain:
- `exportName`: the exported name.
- `svg`: the SVG string.
- `graphExport`: full export data (nodes, edges, closure status, etc.).

---

## Development

Local development uses `npm` scripts:

- `npm run build` - Compile the TypeScript sources into the `dist/` directory.
- `npm run relink` - Re‑link the local package into the workspace (useful when editing the source and wanting the changes to be immediately available in consuming projects).

---

## License

MIT
