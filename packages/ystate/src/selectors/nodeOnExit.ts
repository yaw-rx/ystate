import { map, type Observable, pairwise } from 'rxjs'
import type { NodeData } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * The node the machine leaves, each time it transitions: the node it was
 * at, with its data, as the next one is entered, a self-loop's included.
 * For a machine whose states are the `StateUnion` of its node map, including
 * one whose node map is still a type parameter, the node is typed as one of
 * those states.
 *
 * @param state$ - The machine's `state$`.
 * @returns Each node the machine leaves.
 */
export function nodeOnExit$<TNodes extends Record<string, NodeData>>(state$: Observable<StateUnion<TNodes>>): Observable<StateUnion<TNodes>>
/**
 * The node the machine leaves, each time it transitions, for any other
 * machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @returns Each node the machine leaves.
 */
export function nodeOnExit$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode>
export function nodeOnExit$(state$: Observable<RunningNode>): Observable<RunningNode> {
  return state$.pipe(
    pairwise(),
    map(([left]) => left),
  )
}
