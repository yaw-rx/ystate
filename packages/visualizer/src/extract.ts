import ts from 'typescript';
import type { NamespaceKind } from '@yaw-rx/ystate';
import type { PathedGraph, GraphExport, GraphKind } from './types.js';

interface DefineChain {
    defineArg: ts.Expression;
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

/**
 * Thrown when a graph's nodes or edges are not literal types: the drawing
 * would not be the graph `define()` builds.
 */
export class GraphLiteralError extends Error {
    constructor(graph: string, message: string) {
        super(`${graph}: ${message}`);
        this.name = 'GraphLiteralError';
    }
}

/**
 * The type of a `nodes` or `edges` expression as the checker computes it,
 * spreads and helper calls included; for `edges: (refs) => ({ ... })`, the
 * function's return type.
 */
function recordType(expression: ts.Expression, checker: ts.TypeChecker): ts.Type {
    const inner = unwrapParens(expression);
    if (ts.isArrowFunction(inner) || ts.isFunctionExpression(inner)) {
        const [signature] = checker.getSignaturesOfType(checker.getTypeAtLocation(inner), ts.SignatureKind.Call);
        if (signature) return checker.getReturnTypeOfSignature(signature);
    }
    return checker.getTypeAtLocation(inner);
}

/** The object literal a function's body is, or returns. */
function returnedObjectLiteral(body: ts.ConciseBody | undefined): ts.ObjectLiteralExpression | undefined {
    if (!body) return undefined;
    if (!ts.isBlock(body)) {
        const returned = unwrapParens(body);
        return ts.isObjectLiteralExpression(returned) ? returned : undefined;
    }
    for (const statement of body.statements) {
        if (!ts.isReturnStatement(statement) || !statement.expression) continue;
        const returned = unwrapParens(statement.expression);
        if (ts.isObjectLiteralExpression(returned)) return returned;
    }
    return undefined;
}

/** The object literal a `nodes` or `edges` expression is written as, or that its function returns. */
function objectLiteralOf(expression: ts.Expression): ts.ObjectLiteralExpression | undefined {
    const inner = unwrapParens(expression);
    if (ts.isObjectLiteralExpression(inner)) return inner;
    if (!ts.isArrowFunction(inner) && !ts.isFunctionExpression(inner)) return undefined;
    return returnedObjectLiteral(inner.body);
}

/** The object literal the function a call resolves to returns, for `define(graphOf({ ... }))`. */
function calledObjectLiteral(call: ts.CallExpression, checker: ts.TypeChecker): ts.ObjectLiteralExpression | undefined {
    const declaration = checker.getResolvedSignature(call)?.getDeclaration();
    if (!declaration) return undefined;
    if (ts.isArrowFunction(declaration) || ts.isFunctionExpression(declaration) || ts.isFunctionDeclaration(declaration)) {
        return returnedObjectLiteral(declaration.body);
    }
    return undefined;
}

/** One member of `define()`'s argument: the expression that orders its properties, and its type. */
interface DefineMember {
    expression: ts.Expression;
    type: ts.Type;
}

/**
 * The `nodes`, `edges` or `deps` of `define()`'s argument, written in an
 * object literal, or returned as one by the function the argument calls
 * (`define(graphOf({ ... }))`): the literal orders its properties, and the
 * call's type, instantiated with its arguments, gives them. Any other
 * argument is an error.
 */
function defineMember(
    defineArg: ts.Expression,
    name: string,
    checker: ts.TypeChecker,
    graph: string,
): DefineMember | undefined {
    const argument = unwrapParens(defineArg);
    if (ts.isObjectLiteralExpression(argument)) {
        const expression = property(argument, name);
        return expression && { expression, type: recordType(expression, checker) };
    }
    const returned = ts.isCallExpression(argument) ? calledObjectLiteral(argument, checker) : undefined;
    if (!returned) {
        throw new GraphLiteralError(
            graph,
            "define()'s argument is neither an object literal nor a call to a function returning one",
        );
    }
    const expression = property(returned, name);
    const symbol = checker.getTypeAtLocation(argument).getProperty(name);
    return expression && symbol && { expression, type: checker.getTypeOfSymbolAtLocation(symbol, argument) };
}

/**
 * The properties of a record type, each a literal key, in the order the
 * object is written: a written property in its place, a spread's
 * properties at the spread, in its type's order. An index signature is an
 * error.
 */
function literalProperties(
    expression: ts.Expression,
    type: ts.Type,
    checker: ts.TypeChecker,
    graph: string,
    what: string,
): ts.Symbol[] {
    if (checker.getIndexInfosOfType(type).length > 0) {
        throw new GraphLiteralError(graph, `${what} are not literal: their keys are an index signature`);
    }
    const remaining = new Map(checker.getPropertiesOfType(type).map(property => [property.getName(), property]));
    const ordered: ts.Symbol[] = [];
    const take = (name: string): void => {
        const property = remaining.get(name);
        if (!property) return;
        ordered.push(property);
        remaining.delete(name);
    };
    for (const member of objectLiteralOf(expression)?.properties ?? []) {
        if (ts.isSpreadAssignment(member)) {
            for (const spread of checker.getPropertiesOfType(checker.getTypeAtLocation(member.expression))) {
                take(spread.getName());
            }
        } else if (member.name) {
            const name = propertyName(member.name);
            if (name !== undefined) take(name);
        }
    }
    return [...ordered, ...remaining.values()];
}

/** The string literal type of one property of a type, or `undefined` when it is not one. */
function stringLiteralOf(type: ts.Type, key: string, checker: ts.TypeChecker, at: ts.Node): string | undefined {
    const symbol = type.getProperty(key);
    if (!symbol) return undefined;
    const value = checker.getTypeOfSymbolAtLocation(symbol, at);
    return value.isStringLiteral() ? value.value : undefined;
}

function parseNodes(member: DefineMember | undefined, checker: ts.TypeChecker, graph: string): string[] {
    if (!member) return [];
    return literalProperties(member.expression, member.type, checker, graph, 'nodes').map(node => node.getName());
}

function parseEdges(member: DefineMember | undefined, checker: ts.TypeChecker, graph: string): PathedGraph['edges'] {
    const edges: PathedGraph['edges'] = {};
    if (!member) return edges;
    const { expression } = member;
    for (const edge of literalProperties(expression, member.type, checker, graph, 'edges')) {
        const name = edge.getName();
        const edgeType = checker.getTypeOfSymbolAtLocation(edge, expression);
        const from = stringLiteralOf(edgeType, 'from', checker, expression);
        const on = stringLiteralOf(edgeType, 'on', checker, expression);
        if (from === undefined) throw new GraphLiteralError(graph, `edge '${name}': 'from' is not a string literal`);
        if (on === undefined) throw new GraphLiteralError(graph, `edge '${name}': 'on' is not a string literal`);
        const toSymbol = edgeType.getProperty('to');
        const toType = toSymbol && checker.getTypeOfSymbolAtLocation(toSymbol, expression);
        let to: PathedGraph['edges'][string]['to'] | undefined;
        if (toType?.isStringLiteral()) to = toType.value;
        else if (toType) {
            const dep = stringLiteralOf(toType, 'dep', checker, expression);
            const node = stringLiteralOf(toType, 'node', checker, expression);
            if (dep !== undefined && node !== undefined) to = { __brand: 'depNodeRef', dep, node };
        }
        if (to === undefined) {
            throw new GraphLiteralError(graph, `edge '${name}': 'to' is neither a string literal nor a dependency node`);
        }
        edges[name] = { from, to, on: on as `${string}.next` };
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
        if (!argument) return undefined;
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
        const graph = graphPath ? `${exportName}.${graphPath}` : exportName;
        const nodes = parseNodes(defineMember(current.defineArg, 'nodes', checker, graph), checker, graph);
        const edges = parseEdges(defineMember(current.defineArg, 'edges', checker, graph), checker, graph);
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
        const deps = defineMember(current.defineArg, 'deps', checker, graph)?.expression;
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
