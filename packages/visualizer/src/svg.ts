import type { ElkEdgeSection } from 'elkjs/lib/elk-api.js';
import type { Closure, GraphExport, Theme } from './types.js';
import type { Layout, Node, Edge, Group } from './layout.js';
import { FONT_STACK, textWidth } from './font.js';

const NODE_FONT = 12;
const GROUP_LABEL_FONT = 11;
const EDGE_NAME_FONT = 10;
const EDGE_ON_FONT = 8;
const EDGE_LABEL_LINE = 13;
const EDGE_LABEL_PAD = 10;
const MARGIN = 24;

const lightPalette = [
    ['--bg', '#ffffff'],
    ['--group-stroke', '#c8c8c8'],
    ['--group-text', '#6b6b6b'],
    ['--node-fill', '#f6f6f6'],
    ['--node-stroke', '#9a9a9a'],
    ['--node-text', '#1b1b1b'],
    ['--edge', '#7a7a7a'],
    ['--edge-cross', '#1b1b1b'],
    ['--edge-text', '#3c3c3c'],
    ['--edge-on', '#7a7a7a'],
    ['--chip', '#ffffff'],
    ['--ok', '#3f8f3f'],
    ['--warn', '#b58200'],
    ['--bad', '#c04040'],
];

const darkPalette = [
    ['--bg', '#141414'],
    ['--group-stroke', '#3a3a3a'],
    ['--group-text', '#8a8a8a'],
    ['--node-fill', '#1a1a1a'],
    ['--node-stroke', '#4a4a4a'],
    ['--node-text', '#e5e5e5'],
    ['--edge', '#9a9a9a'],
    ['--edge-cross', '#ffffff'],
    ['--edge-text', '#c0c0c0'],
    ['--edge-on', '#888888'],
    ['--chip', '#111111'],
    ['--ok', '#44aa44'],
    ['--warn', '#ddaa00'],
    ['--bad', '#cc5555'],
];

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function block(palette: string[][]): string {
    return palette.map(([name, value]) => `${name}:${value}`).join(';');
}

function themeCss(theme: Theme): string {
    const light = `svg{${block(lightPalette)}}`;
    const dark = `svg{${block(darkPalette)}}`;
    if (theme === 'light') return light;
    if (theme === 'dark') return dark;
    return `${light}@media(prefers-color-scheme:dark){${dark}}`;
}

function markers(): string {
    const shape = 'M 0 0 L 10 5 L 0 10 Z';
    return ['edge', 'edge-cross', 'bad']
        .map(token =>
            `<marker id="arrow-${token}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">` +
            `<path d="${shape}" fill="var(--${token})"/></marker>`)
        .join('');
}

function traceFor(sections: ElkEdgeSection[]): string[] {
    return sections.map(section => {
        const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
        return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
    });
}

function squiggle(x: number, y: number, width: number): string {
    let path = `M ${x} ${y}`;
    let up = true;
    let drawn = 0;
    while (drawn < width) {
        const step = Math.min(4, width - drawn);
        path += ` q ${step / 2} ${up ? -2 : 2} ${step} 0`;
        up = !up;
        drawn += step;
    }
    return path;
}

function statusToken(closure: Closure): string {
    if (closure.status === 'failed' || closure.status === 'threw') return 'bad';
    if (closure.status === 'ok') return closure.warnings.length > 0 ? 'warn' : 'ok';
    return 'group-stroke';
}

function brokenEdges(graphExport: GraphExport): Set<string> {
    const broken = new Set<string>();
    if (graphExport.closure.status !== 'failed') return broken;
    for (const issue of graphExport.closure.issues) {
        const named = issue as { edge?: unknown };
        if (typeof named.edge === 'string') broken.add(named.edge.split('.').pop() ?? named.edge);
    }
    return broken;
}

function groupSvg(group: Group, token: string): string {
    const dashed = group.kind === 'machine' ? '' : ' stroke-dasharray="4 3"';
    return '<g>' +
        `<rect x="${group.x}" y="${group.y}" width="${group.width}" height="${group.height}" rx="6" fill="none" stroke="var(--${token})" stroke-width="1.5"${dashed}/>` +
        `<text x="${group.x + 12}" y="${group.y + 19}" fill="var(--group-text)" font-size="${GROUP_LABEL_FONT}">${escapeXml(group.label)}</text>` +
        '</g>';
}

function nodeSvg(node: Node, checked: boolean): string {
    const flagged = checked && node.missing;
    const stroke = flagged ? 'bad' : 'node-stroke';
    const dashed = flagged ? ' stroke-dasharray="4 3"' : '';
    const inner = node.terminal
        ? `<rect x="${node.x + 3}" y="${node.y + 3}" width="${node.width - 6}" height="${node.height - 6}" rx="3" fill="none" stroke="var(--${stroke})" stroke-width="1"/>`
        : '';
    return '<g>' +
        `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="4" fill="var(--node-fill)" stroke="var(--${stroke})" stroke-width="1"${dashed}/>` +
        inner +
        `<text x="${node.x + node.width / 2}" y="${node.y + node.height / 2 + 4}" text-anchor="middle" fill="var(--node-text)" font-size="${NODE_FONT}">${escapeXml(node.name)}</text>` +
        '</g>';
}

function edgeSvg(edge: Edge, broken: boolean): string {
    const token = broken ? 'bad' : edge.cross ? 'edge-cross' : 'edge';
    const strokes = traceFor(edge.sections)
        .map(path => `<path d="${path}" fill="none" stroke="var(--${token})" stroke-width="1.5" marker-end="url(#arrow-${token})"/>`)
        .join('');
    const onText = `(${edge.on})`;
    const onWidth = textWidth(onText, EDGE_ON_FONT);
    const width = Math.max(textWidth(edge.name, EDGE_NAME_FONT), onWidth) + EDGE_LABEL_PAD;
    const underline = broken
        ? `<path d="${squiggle(edge.labelX - onWidth / 2, edge.labelY + EDGE_LABEL_LINE + 1, onWidth)}" fill="none" stroke="var(--bad)" stroke-width="1"/>`
        : '';
    return strokes +
        '<g>' +
        `<rect x="${edge.labelX - width / 2}" y="${edge.labelY - EDGE_LABEL_LINE}" width="${width}" height="${EDGE_LABEL_LINE * 2}" rx="3" fill="var(--chip)" opacity="0.9"/>` +
        `<text x="${edge.labelX}" y="${edge.labelY}" text-anchor="middle" fill="var(--${broken ? 'bad' : 'edge-text'})" font-size="${EDGE_NAME_FONT}">${escapeXml(edge.name)}</text>` +
        `<text x="${edge.labelX}" y="${edge.labelY + EDGE_LABEL_LINE - 2}" text-anchor="middle" fill="var(--edge-on)" font-size="${EDGE_ON_FONT}" font-style="italic">${escapeXml(onText)}</text>` +
        underline +
        '</g>';
}

export function emitSvg(graphExport: GraphExport, layout: Layout, theme: Theme, transparent: boolean): string {
    const width = layout.width + MARGIN * 2;
    const height = layout.height + MARGIN * 2;
    const checked = graphExport.closure.status !== 'skipped';
    const token = statusToken(graphExport.closure);
    const broken = brokenEdges(graphExport);
    const body = [
        ...layout.groups.map(group => groupSvg(group, token)),
        ...layout.edges.map(edge => edgeSvg(edge, broken.has(edge.name))),
        ...layout.nodes.map(node => nodeSvg(node, checked)),
    ].join('');
    const background = transparent ? '' : `<rect width="${width}" height="${height}" fill="var(--bg)"/>`;
    const pageBackground = transparent ? 'transparent' : 'var(--bg)';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${width} ${height}" style="background:${pageBackground}" font-family='${FONT_STACK}'>` +
        `<style>${themeCss(theme)}</style>` +
        `<defs>${markers()}</defs>` +
        background +
        `<g transform="translate(${MARGIN},${MARGIN})">${body}</g>` +
        '</svg>';
}
