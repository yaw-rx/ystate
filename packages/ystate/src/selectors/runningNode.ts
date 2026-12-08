import type { NodeData } from '../graph.js'

/**
 * A node as a running machine's `state$` emits it: its name and its data,
 * one atomic unit.
 */
export type RunningNode = { node: string; data: NodeData }
