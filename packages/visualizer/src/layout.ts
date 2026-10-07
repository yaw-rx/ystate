import ElkConstructor from 'elkjs/lib/elk.bundled.js';
import type { ELK, ELKConstructorArguments, ElkNode, ElkExtendedEdge, ElkEdgeSection } from 'elkjs/lib/elk-api.js';
import type { NamespaceKind } from '@yaw-rx/ystate';
import type { GraphExport, PathedGraph, GraphKind } from './types.js';
import { textWidth } from './font.js';

const Elk = ElkConstructor as unknown as new (args?: ELKConstructorArguments) => ELK;
const NODE_FONT = 12;
const NODE_HEIGHT = 38;
const NODE_PAD_X = 16;
const NODE_MIN_WIDTH = 84;
const GROUP_HEADER = 30;
const GROUP_LABEL_FONT = 11;
const EDGE_NAME_FONT = 10;
const EDGE_ON_FONT = 8;
const EDGE_LABEL_LINE = 13;
const EDGE_LABEL_PAD = 10;

export interface Node {
    id: string;
    graphPath: string;
    name: string;
    missing: boolean;
    terminal: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Edge {
    id: string;
    graphPath: string;
    name: string;
    on: string;
    cross: boolean;
    labelX: number;
    labelY: number;
    sections: ElkEdgeSection[];
}

export interface Group {
    id: string;
    graphPath: string;
    label: string;
    kind: GraphKind;
    relation: NamespaceKind | null;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Layout {
    nodes: Node[];
    edges: Edge[];
    groups: Group[];
    width: number;
    height: number;
}

function groupCaption(graph: PathedGraph): string {
    if (graph.relation === null) return graph.label;
    return `${graph.path} [${graph.relation}]`;
}

function offset(sections: ElkEdgeSection[], dx: number, dy: number): ElkEdgeSection[] {
    return sections.map(section => ({
        ...section,
        startPoint: { x: section.startPoint.x + dx, y: section.startPoint.y + dy },
        endPoint: { x: section.endPoint.x + dx, y: section.endPoint.y + dy },
        bendPoints: section.bendPoints?.map(point => ({ x: point.x + dx, y: point.y + dy })),
    }));
}

export async function arrangeExport(graphExport: GraphExport): Promise<Layout> {
    const elk = new Elk();
    const groupsByPath = new Map<string, { elk: ElkNode; graph: PathedGraph; declared: Set<string> }>();
    const nodeIds = new Map<string, string>();
    const nodeMeta = new Map<string, { graphPath: string; name: string; missing: boolean; terminal: boolean }>();
    const edgeMeta = new Map<string, { graphPath: string; name: string; on: string; cross: boolean }>();
    const rootEdges: ElkExtendedEdge[] = [];
    let counter = 0;

    for (const graph of graphExport.graphs) {
        const caption = groupCaption(graph);
        groupsByPath.set(graph.path, {
            graph,
            declared: new Set(graph.nodes),
            elk: {
                id: `group${counter++}`,
                children: [],
                edges: [],
                labels: [{ text: caption, width: textWidth(caption, GROUP_LABEL_FONT), height: GROUP_LABEL_FONT }],
                layoutOptions: {
                    'elk.algorithm': 'layered',
                    'elk.direction': 'RIGHT',
                    'elk.padding': `[top=${GROUP_HEADER},left=12,bottom=12,right=12]`,
                    'elk.spacing.nodeNode': '28',
                    'elk.spacing.edgeNode': '18',
                    'elk.spacing.edgeEdge': '14',
                    'elk.layered.spacing.nodeNodeBetweenLayers': '48',
                    'elk.layered.spacing.edgeNodeBetweenLayers': '18',
                },
            },
        });
    }

    const nodeId = (graphPath: string, name: string): string | undefined => {
        const entry = groupsByPath.get(graphPath);
        if (!entry) return undefined;
        const key = `${graphPath} ${name}`;
        const existing = nodeIds.get(key);
        if (existing) return existing;
        const id = `node${counter++}`;
        nodeIds.set(key, id);
        nodeMeta.set(id, {
            graphPath,
            name,
            missing: !entry.declared.has(name),
            terminal: entry.graph.F.includes(name),
        });
        entry.elk.children?.push({
            id,
            width: Math.max(NODE_MIN_WIDTH, textWidth(name, NODE_FONT) + NODE_PAD_X * 2),
            height: NODE_HEIGHT,
        });
        return id;
    };

    for (const graph of graphExport.graphs) {
        for (const name of graph.nodes) nodeId(graph.path, name);
    }

    for (const graph of graphExport.graphs) {
        const entry = groupsByPath.get(graph.path);
        if (!entry) continue;
        for (const [name, edge] of Object.entries(graph.edges)) {
            const source = nodeId(graph.path, edge.from);
            const cross = typeof edge.to !== 'string';
            const target = typeof edge.to === 'string'
                ? nodeId(graph.path, edge.to)
                : nodeId(graph.path ? `${graph.path}.${edge.to.dep}` : edge.to.dep, edge.to.node);
            if (!source || !target) continue;
            const id = `edge${counter++}`;
            const width = Math.max(textWidth(name, EDGE_NAME_FONT), textWidth(`(${edge.on})`, EDGE_ON_FONT));
            const elkEdge: ElkExtendedEdge = {
                id,
                sources: [source],
                targets: [target],
                labels: [{ text: name, width: width + EDGE_LABEL_PAD, height: EDGE_LABEL_LINE * 2 }],
            };
            edgeMeta.set(id, { graphPath: graph.path, name, on: edge.on, cross });
            if (cross) rootEdges.push(elkEdge);
            else entry.elk.edges?.push(elkEdge);
        }
    }

    const root: ElkNode = {
        id: 'root',
        children: [...groupsByPath.values()].map(entry => entry.elk),
        edges: rootEdges,
        layoutOptions: {
            'elk.algorithm': 'layered',
            'elk.direction': 'DOWN',
            'elk.spacing.nodeNode': '32',
            'elk.spacing.componentSpacing': '32',
            'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        },
    };
    const layout = await elk.layout(root);

    const nodes: Node[] = [];
    const edges: Edge[] = [];
    const groups: Group[] = [];

    for (const group of layout.children ?? []) {
        const entry = [...groupsByPath.values()].find(candidate => candidate.elk.id === group.id);
        if (!entry) continue;
        const gx = group.x ?? 0;
        const gy = group.y ?? 0;
        groups.push({
            id: group.id,
            graphPath: entry.graph.path,
            label: groupCaption(entry.graph),
            kind: entry.graph.kind,
            relation: entry.graph.relation,
            x: gx,
            y: gy,
            width: group.width ?? 0,
            height: group.height ?? 0,
        });
        for (const child of group.children ?? []) {
            const meta = nodeMeta.get(child.id);
            if (!meta) continue;
            nodes.push({
                id: child.id,
                graphPath: meta.graphPath,
                name: meta.name,
                missing: meta.missing,
                terminal: meta.terminal,
                x: gx + (child.x ?? 0),
                y: gy + (child.y ?? 0),
                width: child.width ?? NODE_MIN_WIDTH,
                height: child.height ?? NODE_HEIGHT,
            });
        }
        for (const edge of group.edges ?? []) {
            const meta = edgeMeta.get(edge.id);
            if (!meta) continue;
            const label = edge.labels?.[0];
            edges.push({
                id: edge.id,
                graphPath: meta.graphPath,
                name: meta.name,
                on: meta.on,
                cross: meta.cross,
                labelX: gx + (label?.x ?? 0) + (label?.width ?? 0) / 2,
                labelY: gy + (label?.y ?? 0) + EDGE_LABEL_LINE,
                sections: offset(edge.sections ?? [], gx, gy),
            });
        }
    }

    for (const edge of layout.edges ?? []) {
        const meta = edgeMeta.get(edge.id);
        if (!meta) continue;
        const label = edge.labels?.[0];
        edges.push({
            id: edge.id,
            graphPath: meta.graphPath,
            name: meta.name,
            on: meta.on,
            cross: meta.cross,
            labelX: (label?.x ?? 0) + (label?.width ?? 0) / 2,
            labelY: (label?.y ?? 0) + EDGE_LABEL_LINE,
            sections: edge.sections ?? [],
        });
    }

    return { nodes, edges, groups, width: layout.width ?? 0, height: layout.height ?? 0 };
}
