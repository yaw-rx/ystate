import type { NodeData, NodeName } from '../graph.js'
import type { NodeState, StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * Whether a node is the one named `name`. In a `filter`, it keeps the nodes
 * with that name and types their data as that node's.
 *
 * @param name - The node's name.
 * @returns A predicate on nodes.
 */
export function isNode<TName extends string>(
  name: TName,
): <TNode extends { node: string }>(node: TNode) => node is Extract<TNode, { node: TName }>
/**
 * Whether a node is the one named `name`, for a graph whose node map is
 * still a type parameter: `isNode<TNodes, TName>(name)`, the name checked
 * against the node map. In a `filter`, it keeps the nodes with that name and
 * types their data through the node map.
 *
 * @param name - The node's name.
 * @returns A predicate on nodes.
 */
export function isNode<TNodes extends Record<string, NodeData>, TName extends NodeName<TNodes>>(
  name: TName,
): (node: StateUnion<TNodes>) => node is NodeState<TNodes, TName>
export function isNode(name: string) {
  return (node: RunningNode) => node.node === name
}
