import { filter, map, type Observable } from 'rxjs'
import { isNode } from './isNode.js'
import { nodeOnEntry$ } from './nodeOnEntry.js'
import type { RunningNode } from './runningNode.js'

/**
 * The data of the node named `name`, once, when the machine enters it
 * next; nothing when it enters another node (`nodeOnEntry$`).
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, once, as the machine enters it.
 */
export function nodeDataOnEntry$<TNode extends RunningNode, TName extends TNode['node']>(
  state$: Observable<TNode>,
  name: TName,
): Observable<Extract<TNode, { node: TName }>['data']> {
  return nodeOnEntry$(state$).pipe(
    filter(isNode(name)),
    map((node) => node.data),
  )
}
