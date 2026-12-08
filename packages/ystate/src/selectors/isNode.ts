/**
 * Whether a node is the one named `name`. In a `filter`, it keeps the nodes
 * with that name and types their data as that node's.
 *
 * @param name - The node's name.
 * @returns A predicate on nodes.
 */
export const isNode =
  <TName extends string>(name: TName) =>
  <TNode extends { node: string }>(node: TNode): node is Extract<TNode, { node: TName }> =>
    node.node === name
