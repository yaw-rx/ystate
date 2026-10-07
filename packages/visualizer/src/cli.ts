#!/usr/bin/env node
import { Command } from 'commander';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createProgram } from './program.js';
import { diagramFile } from './index.js';
import type { Theme } from './types.js';

function safeName(value: string): string {
    return value.replace(/[^A-Za-z0-9._-]/g, '-');
}

const program = new Command();

program
    .name('ystate-visualizer')
    .argument('<entries...>', 'TypeScript files to draw ystate graphs from')
    .option('-o, --out-dir <dir>', 'where the .svg files go', 'ystate-graphs')
    .option('-t, --theme <name>', 'auto | light | dark', 'auto')
    .option('--tsconfig <path>', 'tsconfig to resolve with (default: nearest to the entry)')
    .option('--check', 'run close()/validate() and mark issues on the diagram', false)
    .option('--strict', 'exit 1 when any export fails closure (implies --check)', false)
    .option('--transparent', 'no background rect, so the SVG composites over the page', false)
    .action(async (entries: string[], options: { outDir: string; theme: string; tsconfig?: string; check: boolean; strict: boolean; transparent: boolean }) => {
        if (!['auto', 'light', 'dark'].includes(options.theme)) {
            program.error(`unknown theme '${options.theme}', expected auto | light | dark`);
        }

        const resolvedEntries = entries.map(entry => path.resolve(entry));
        const outDir = path.resolve(options.outDir);
        const compilerProgram = createProgram(resolvedEntries, options.tsconfig);
        const check = options.check || options.strict;
        await mkdir(outDir, { recursive: true });

        let written = 0;
        let failed = 0;
        for (const entry of resolvedEntries) {
            const diagrams = await diagramFile(entry, {
                program: compilerProgram,
                theme: options.theme as Theme,
                closure: check,
                transparent: options.transparent,
            });
            if (diagrams.length === 0) {
                console.error(`${path.relative(process.cwd(), entry)}: no graphs exported`);
                continue;
            }
            const prefix = resolvedEntries.length > 1 ? `${path.basename(entry, path.extname(entry))}.` : '';
            for (const diagram of diagrams) {
                const file = path.join(outDir, `${safeName(prefix + diagram.exportName)}.svg`);
                await writeFile(file, diagram.svg, 'utf8');
                written++;
                const closure = diagram.graphExport.closure;
                const status = closure.status === 'ok'
                    ? closure.warnings.length > 0 ? `ok, ${closure.warnings.length} warning(s)` : 'ok'
                    : closure.status === 'failed'
                        ? `FAILED, ${closure.issues.length} issue(s)`
                        : closure.status;
                if (closure.status !== 'ok') failed++;
                console.log(`${path.relative(process.cwd(), file)}  [${diagram.graphExport.kind}] ${status}`);
            }
        }

        if (written === 0) process.exitCode = 1;
        else if (options.strict && failed > 0) process.exitCode = 1;
    });

program.parseAsync().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
