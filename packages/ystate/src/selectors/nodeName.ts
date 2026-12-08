import { distinctUntilChanged, map, type Observable } from 'rxjs'
import type { RunningNode } from './runningNode.js'

/**
 * The name of the node the machine is at, each time it changes: a
 * self-loop, which stays at the same node, does not emit.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node's name, each time it changes.
 */
export function nodeName$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode['node']> {
  return state$.pipe(
    map((node) => node.node),
    distinctUntilChanged(),
  )
}
