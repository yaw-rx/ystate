import { closeGraphSet, closeMachineSet, validateMachineSet } from '@yaw-rx/ystate';
import type { IncidenceMachine, NodeData, EdgeDef, TransitionDef } from '@yaw-rx/ystate';
import type { PathedGraph, Closure, ClosureIssue, Warning } from './types.js';

type PlainMachine = IncidenceMachine<Record<string, NodeData>, Record<string, EdgeDef>, Record<string, TransitionDef>>;

const noop = (): Record<string, never> => ({});

function sanitize<T>(value: unknown): T {
    return JSON.parse(JSON.stringify(value, (key, entry: unknown) => {
        if (key === 'graphs') return undefined;
        return typeof entry === 'function' ? undefined : entry;
    })) as T;
}

function rebuild(graphs: PathedGraph[], graphPath: string): PlainMachine {
    const graph = graphs.find(candidate => candidate.path === graphPath);
    if (!graph) throw new Error(`no graph at path '${graphPath}'`);
    const deps: PlainMachine['deps'] = {};
    for (const child of graphs.filter(candidate => candidate.parent === graphPath)) {
        deps[child.label] = rebuild(graphs, child.path);
    }
    const transitions: Record<string, TransitionDef> = {};
    for (const [name, handlers] of Object.entries(graph.transitions)) {
        const definition: Record<string, unknown> = {};
        for (const handler of handlers) definition[handler] = noop;
        transitions[name] = definition as unknown as TransitionDef;
    }
    const nodes = Object.fromEntries(graph.nodes.map(name => [name, {}]));
    const rebuilt = { nodes, edges: graph.edges, deps, transitions };
    return { ...rebuilt, source: rebuilt } as unknown as PlainMachine;
}

export function computeClosure(graphs: PathedGraph[]): Closure {
    try {
        const machine = rebuild(graphs, '');
        if (graphs[0].kind === 'graph-set') {
            closeGraphSet(machine);
            return { status: 'ok', warnings: [] };
        }
        return { status: 'ok', warnings: sanitize<Warning[]>(validateMachineSet(closeMachineSet(machine))) };
    } catch (error) {
        const issues = (error as { issues?: unknown }).issues;
        if (Array.isArray(issues)) return { status: 'failed', issues: sanitize<ClosureIssue[]>(issues) };
        return { status: 'threw', message: error instanceof Error ? error.message : String(error) };
    }
}
