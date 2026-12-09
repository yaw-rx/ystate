import { filter, Observable, take } from 'rxjs'
import type { NodeData } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * The node the machine enters next, once: for a transition's `$` to read
 * the node it was subscribed for.
 *
 * The runtime subscribes the entered node's `$` before it emits the node on
 * `state$`, so while a `$` subscribes, `state$` replays the node being left,
 * or nothing while the machine starts. The first node after that is the one
 * entered, a self-loop's included. Each `$` is subscribed afresh on each
 * entry, so each entry gives its own node. For a machine whose states are
 * the `StateUnion` of its node map, including one whose node map is still a
 * type parameter, the node is typed as one of those states.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node entered, once.
 */
export function nodeOnEntry$<TNodes extends Record<string, NodeData>>(state$: Observable<StateUnion<TNodes>>): Observable<StateUnion<TNodes>>
/**
 * The node the machine enters next, once, for any other machine's states,
 * such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node entered, once.
 */
export function nodeOnEntry$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode>
export function nodeOnEntry$(state$: Observable<RunningNode>): Observable<RunningNode> {
  return new Observable<RunningNode>((subscriber) => {
    let subscribing = true
    const subscription = state$
      .pipe(
        filter(() => !subscribing),
        take(1),
      )
      .subscribe(subscriber)
    subscribing = false
    return subscription
  })
}
