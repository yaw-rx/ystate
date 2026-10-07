import type {
    Machine,
    IncidenceGraphSet,
    NodeData,
    EdgeDef,
    NamespaceKind,
    MachineSetMixin,
    IncidenceGraphSetClosureError,
    IncidenceMachineClosureError,
} from '@yaw-rx/ystate';

type AnyGraphSet = IncidenceGraphSet<Record<string, NodeData>, Record<string, EdgeDef>>;
export type GraphKind = 'graph-set' | 'machine';

export type ClosureIssue =
    | IncidenceGraphSetClosureError['issues'][number]
    | IncidenceMachineClosureError['issues'][number];

export type Warning = ReturnType<MachineSetMixin['validate']>[number];

export interface PathedGraph {
    path: string;
    parent: string | null;
    label: string;
    kind: GraphKind;
    relation: NamespaceKind | null;
    nodes: string[];
    edges: AnyGraphSet['edges'];
    F: Machine['F'];
    transitions: Record<string, string[]>;
}

export type Closure =
    | { status: 'ok'; warnings: Warning[] }
    | { status: 'failed'; issues: ClosureIssue[] }
    | { status: 'threw'; message: string }
    | { status: 'skipped' };

export interface GraphExport {
    name: string;
    kind: GraphKind;
    graphs: PathedGraph[];
    closure: Closure;
}

export type Theme = 'auto' | 'light' | 'dark';
