import { filter, map, type Observable } from 'rxjs'
import { isNode } from './isNode.js'
import { nodeOnExit$ } from './nodeOnExit.js'
import type { RunningNode } from './runningNode.js'

/**
 * The data of the node named `name`, each time the machine leaves it
 * (`nodeOnExit$`).
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, each time the machine leaves it.
 */
export function nodeDataOnExit$<TNode extends RunningNode, TName extends TNode['node']>(
  state$: Observable<TNode>,
  name: TName,
): Observable<Extract<TNode, { node: TName }>['data']> {
  return nodeOnExit$(state$).pipe(
    filter(isNode(name)),
    map((node) => node.data),
  )
}
