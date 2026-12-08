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
export const nodeHas =
  <TKey extends string, TValue extends Primitive>(key: TKey, value: TValue) =>
  <TNode extends { node: string; data: { [K in TKey]: unknown } }>(node: TNode): node is TNode & { data: { [K in TKey]: TValue } } =>
    node.data[key] === value
