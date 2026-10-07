import ts from 'typescript';
import type { NamespaceKind } from '@yaw-rx/ystate';
import type { PathedGraph, GraphExport, GraphKind } from './types.js';

interface DefineChain {
    defineArg: ts.ObjectLiteralExpression;
    implementArg?: ts.ObjectLiteralExpression;
    declaration: ts.Node;
}

function propertyName(name: ts.PropertyName): string | undefined {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
    return undefined;
}

function property(object: ts.ObjectLiteralExpression, wanted: string): ts.Expression | undefined {
    for (const member of object.properties) {
        if (ts.isPropertyAssignment(member) && propertyName(member.name) === wanted) return member.initializer;
        if (ts.isShorthandPropertyAssignment(member) && member.name.text === wanted) return member.name;
    }
    return undefined;
}

function literalKeys(expression: ts.Expression | undefined): string[] {
    if (!expression || !ts.isObjectLiteralExpression(expression)) return [];
    const keys: string[] = [];
    for (const member of expression.properties) {
        const name = member.name ? propertyName(member.name) : undefined;
        if (name !== undefined) keys.push(name);
    }
    return keys;
}

function unwrapParens(expression: ts.Expression): ts.Expression {
    return ts.isParenthesizedExpression(expression) ? unwrapParens(expression.expression) : expression;
}

function objectFromEdges(expression: ts.Expression | undefined): ts.ObjectLiteralExpression | undefined {
    if (!expression) return undefined;
    const inner = unwrapParens(expression);
    if (ts.isObjectLiteralExpression(inner)) return inner;
    if (!ts.isArrowFunction(inner) && !ts.isFunctionExpression(inner)) return undefined;
    if (!ts.isBlock(inner.body)) {
        const body = unwrapParens(inner.body);
        return ts.isObjectLiteralExpression(body) ? body : undefined;
    }
    for (const statement of inner.body.statements) {
        if (!ts.isReturnStatement(statement) || !statement.expression) continue;
        const returned = unwrapParens(statement.expression);
        if (ts.isObjectLiteralExpression(returned)) return returned;
    }
    return undefined;
}

function parseTarget(expression: ts.Expression): PathedGraph['edges'][string]['to'] | undefined {
    if (ts.isStringLiteral(expression)) return expression.text;
    if (!ts.isPropertyAccessExpression(expression)) return undefined;
    const node = expression.name.text;
    const nodesAccess = expression.expression;
    if (!ts.isPropertyAccessExpression(nodesAccess) || nodesAccess.name.text !== 'nodes') return undefined;
    const depAccess = nodesAccess.expression;
    if (!ts.isPropertyAccessExpression(depAccess)) return undefined;
    return { __brand: 'depNodeRef', dep: depAccess.name.text, node };
}

function parseEdges(expression: ts.Expression | undefined): PathedGraph['edges'] {
    const edges: PathedGraph['edges'] = {};
    const object = objectFromEdges(expression);
    if (!object) return edges;
    for (const member of object.properties) {
        if (!ts.isPropertyAssignment(member)) continue;
        const name = propertyName(member.name);
        const value = unwrapParens(member.initializer);
        if (name === undefined || !ts.isObjectLiteralExpression(value)) continue;
        const from = property(value, 'from');
        const to = property(value, 'to');
        const on = property(value, 'on');
        if (!from || !to || !on) continue;
        if (!ts.isStringLiteral(from) || !ts.isStringLiteral(on)) continue;
        const target = parseTarget(unwrapParens(to));
        if (target === undefined) continue;
        edges[name] = { from: from.text, to: target, on: on.text as `${string}.next` };
    }
    return edges;
}

function parseTransitions(object: ts.ObjectLiteralExpression | undefined): Record<string, string[]> {
    const transitions: Record<string, string[]> = {};
    if (!object) return transitions;
    for (const member of object.properties) {
        if (!ts.isPropertyAssignment(member)) continue;
        const name = propertyName(member.name);
        if (name === undefined) continue;
        const value = unwrapParens(member.initializer);
        transitions[name] = ts.isObjectLiteralExpression(value) ? literalKeys(value) : [];
    }
    return transitions;
}

function chainFromCall(expression: ts.Expression, declaration: ts.Node): DefineChain | undefined {
    if (!ts.isCallExpression(expression)) return undefined;
    const callee = expression.expression;
    if (ts.isIdentifier(callee)) {
        if (callee.text !== 'define') return undefined;
        const argument = expression.arguments[0];
        if (!argument || !ts.isObjectLiteralExpression(argument)) return undefined;
        return { defineArg: argument, declaration };
    }
    if (!ts.isPropertyAccessExpression(callee)) return undefined;
    const inner = chainFromCall(callee.expression, declaration);
    if (!inner) return undefined;
    if (callee.name.text !== 'implement') return inner;
    const argument = expression.arguments[0];
    return {
        ...inner,
        implementArg: argument && ts.isObjectLiteralExpression(argument) ? argument : undefined,
    };
}

function resolveChain(
    expression: ts.Expression,
    checker: ts.TypeChecker,
    seen: Set<ts.Node>,
): DefineChain | undefined {
    const direct = chainFromCall(expression, expression);
    if (direct) return direct;
    if (!ts.isIdentifier(expression) && !ts.isPropertyAccessExpression(expression)) return undefined;
    let symbol = checker.getSymbolAtLocation(expression);
    if (!symbol) return undefined;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
    if (!declaration || seen.has(declaration)) return undefined;
    seen.add(declaration);
    if (!ts.isVariableDeclaration(declaration) || !declaration.initializer) return undefined;
    return resolveChain(declaration.initializer, checker, seen);
}

function collect(chain: DefineChain, exportName: string, checker: ts.TypeChecker): PathedGraph[] {
    const graphs: PathedGraph[] = [];
    const walk = (
        current: DefineChain,
        graphPath: string,
        parent: string | null,
        label: string,
        relation: NamespaceKind | null,
        seen: Set<ts.Node>,
    ): void => {
        const nodes = literalKeys(property(current.defineArg, 'nodes'));
        const edges = parseEdges(property(current.defineArg, 'edges'));
        const sources = new Set(Object.values(edges).map(edge => edge.from));
        const referenced = new Set<string>();
        for (const edge of Object.values(edges)) {
            if (typeof edge.to !== 'string') referenced.add(edge.to.dep);
        }
        graphs.push({
            path: graphPath,
            parent,
            label,
            kind: current.implementArg ? 'machine' : ('graph-set' as GraphKind),
            relation,
            nodes,
            edges,
            F: nodes.filter(node => !sources.has(node)),
            transitions: parseTransitions(current.implementArg),
        });
        const deps = property(current.defineArg, 'deps');
        if (!deps || !ts.isObjectLiteralExpression(deps)) return;
        for (const member of deps.properties) {
            const key = member.name ? propertyName(member.name) : undefined;
            if (key === undefined) continue;
            const value = ts.isPropertyAssignment(member)
                ? member.initializer
                : ts.isShorthandPropertyAssignment(member)
                    ? member.name
                    : undefined;
            if (!value) continue;
            const depChain = resolveChain(value, checker, new Set(seen));
            if (!depChain) continue;
            walk(
                depChain,
                graphPath ? `${graphPath}.${key}` : key,
                graphPath,
                key,
                referenced.has(key) ? 'unioned' : 'disjoint',
                new Set(seen).add(depChain.declaration),
            );
        }
    };
    walk(chain, '', null, exportName, null, new Set([chain.declaration]));
    return graphs;
}

export function extractExports(program: ts.Program, entry: string): GraphExport[] {
    const checker = program.getTypeChecker();
    const sourceFile = program.getSourceFile(entry);
    if (!sourceFile) throw new Error(`${entry} is not part of the TypeScript program`);
    const moduleSymbol = checker.getSymbolAtLocation(sourceFile);
    if (!moduleSymbol) return [];
    const found: GraphExport[] = [];
    for (const exported of checker.getExportsOfModule(moduleSymbol)) {
        let symbol = exported;
        if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
        const declaration = symbol.valueDeclaration ?? symbol.declarations?.[0];
        if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) continue;
        const chain = resolveChain(declaration.initializer, checker, new Set([declaration]));
        if (!chain) continue;
        const graphs = collect(chain, exported.name, checker);
        found.push({
            name: exported.name,
            kind: graphs[0].kind,
            graphs,
            closure: { status: 'skipped' },
        });
    }
    return found;
}
