import type { NodeData, NodeName } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/** A value `nodeHas` can compare a field against with `===`. */
export type Primitive = string | number | boolean | bigint | null | undefined

/**
 * Whether a node's data has `value` in its field `key`. In a `filter`, it
 * keeps the nodes whose data has that value there and types the field as
 * it. `value` is a primitive, compared with `===`.
 *
 * @param key - The field of the node's data.
 * @param value - The value the field must have.
 * @returns A predicate on nodes.
 */
export function nodeHas<TKey extends string, TValue extends Primitive>(
  key: TKey,
  value: TValue,
): <TNode extends { node: string; data: { [K in TKey]: unknown } }>(node: TNode) => node is TNode & { data: { [K in TKey]: TValue } }
/**
 * Whether a node's data has `value` in its field `key`, for a graph whose
 * node map is still a type parameter: `nodeHas<TNodes, TKey, TValue>(key,
 * value)`, the key checked as a field of every node in the node map. In a
 * `filter`, it keeps the nodes whose data has that value there and types the
 * field as it. `value` is a primitive, compared with `===`.
 *
 * @param key - The field of the node's data.
 * @param value - The value the field must have.
 * @returns A predicate on nodes.
 */
export function nodeHas<
  TNodes extends Record<string, NodeData>,
  TKey extends keyof TNodes[NodeName<TNodes>] & string,
  TValue extends Primitive,
>(key: TKey, value: TValue): (node: StateUnion<TNodes>) => node is StateUnion<TNodes> & { data: { [K in TKey]: TValue } }
export function nodeHas(key: string, value: Primitive) {
  return (node: RunningNode) => node.data[key] === value
}
