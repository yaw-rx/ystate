import { filter, map, type Observable } from 'rxjs'
import { isNode } from './isNode.js'
import type { RunningNode } from './runningNode.js'

/**
 * The data of the node named `name`, every time the machine is at it: each
 * entry, a self-loop's included, and the node it is at when subscribed.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, each time the machine is at it.
 */
export function nodeData$<TNode extends RunningNode, TName extends TNode['node']>(
  state$: Observable<TNode>,
  name: TName,
): Observable<Extract<TNode, { node: TName }>['data']> {
  return state$.pipe(
    filter(isNode(name)),
    map((node) => node.data),
  )
}
