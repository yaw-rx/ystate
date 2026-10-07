import path from 'node:path';
import ts from 'typescript';
import { createProgram } from './program.js';
import { extractExports } from './extract.js';
import { computeClosure } from './closure.js';
import { arrangeExport } from './layout.js';
import { emitSvg } from './svg.js';
import type { GraphExport, Theme } from './types.js';

export type { GraphExport, PathedGraph, Closure, ClosureIssue, Warning, Theme, GraphKind } from './types.js';
export { createProgram } from './program.js';
export { extractExports } from './extract.js';
export { computeClosure } from './closure.js';
export { arrangeExport } from './layout.js';
export { emitSvg } from './svg.js';

export interface DiagramOptions {
    tsconfig?: string;
    theme?: Theme;
    closure?: boolean;
    transparent?: boolean;
    program?: ts.Program;
}

export interface Diagram {
    exportName: string;
    svg: string;
    graphExport: GraphExport;
}

export async function diagramFile(entry: string, options: DiagramOptions = {}): Promise<Diagram[]> {
    const resolved = path.resolve(entry);
    const program = options.program ?? createProgram([resolved], options.tsconfig);
    const theme = options.theme ?? 'auto';
    const transparent = options.transparent ?? false;
    const diagrams: Diagram[] = [];
    for (const graphExport of extractExports(program, resolved)) {
        if (options.closure === true) graphExport.closure = computeClosure(graphExport.graphs);
        const layout = await arrangeExport(graphExport);
        diagrams.push({ exportName: graphExport.name, svg: emitSvg(graphExport, layout, theme, transparent), graphExport });
    }
    return diagrams;
}
