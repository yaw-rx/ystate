import ts from 'typescript';
import { existsSync } from 'node:fs';
import path from 'node:path';

export function findUp(from: string, file: string): string | undefined {
    let dir = path.dirname(path.resolve(from));
    for (;;) {
        const candidate = path.join(dir, file);
        if (existsSync(candidate)) return candidate;
        const parent = path.dirname(dir);
        if (parent === dir) return undefined;
        dir = parent;
    }
}

const fallbackOptions: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    allowJs: true,
    skipLibCheck: true,
};

export function compilerOptionsFor(entry: string, tsconfigPath?: string): ts.CompilerOptions {
    const configPath = tsconfigPath ?? findUp(entry, 'tsconfig.json');
    if (!configPath) return { ...fallbackOptions, noEmit: true };
    const read = ts.readConfigFile(configPath, ts.sys.readFile);
    if (read.error) return { ...fallbackOptions, noEmit: true };
    const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(configPath));
    return { ...parsed.options, noEmit: true };
}

export function createProgram(entries: string[], tsconfigPath?: string): ts.Program {
    const roots = entries.map(entry => path.resolve(entry));
    return ts.createProgram(roots, compilerOptionsFor(roots[0], tsconfigPath));
}
