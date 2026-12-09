import { map, type Observable, switchMap, timer } from 'rxjs'
import type { NodeData } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * How long, in ms, the machine has been at the node it is at, every
 * `everyMs`, counting again from 0 each time it enters a node, a
 * self-loop's included, for a machine whose states are the `StateUnion` of
 * its node map, including one whose node map is still a type parameter.
 *
 * @param state$ - The machine's `state$`.
 * @param everyMs - How often to emit (default: 1000).
 * @returns The ms since the machine entered its node, every `everyMs`.
 */
export function timeAtNode$<TNodes extends Record<string, NodeData>>(state$: Observable<StateUnion<TNodes>>, everyMs?: number): Observable<number>
/**
 * How long, in ms, the machine has been at the node it is at, every
 * `everyMs`, for any other machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @param everyMs - How often to emit (default: 1000).
 * @returns The ms since the machine entered its node, every `everyMs`.
 */
export function timeAtNode$<TNode extends RunningNode>(state$: Observable<TNode>, everyMs?: number): Observable<number>
export function timeAtNode$(state$: Observable<RunningNode>, everyMs = 1000): Observable<number> {
  return state$.pipe(
    switchMap(() => {
      const enteredAt = Date.now()
      return timer(0, everyMs).pipe(map(() => Date.now() - enteredAt))
    }),
  )
}
