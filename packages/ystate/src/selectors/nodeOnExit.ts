import { map, type Observable, pairwise } from 'rxjs'
import type { RunningNode } from './runningNode.js'

/**
 * The node the machine leaves, each time it transitions: the node it was
 * at, with its data, as the next one is entered, a self-loop's included.
 *
 * @param state$ - The machine's `state$`.
 * @returns Each node the machine leaves.
 */
export function nodeOnExit$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode> {
  return state$.pipe(
    pairwise(),
    map(([left]) => left),
  )
}
