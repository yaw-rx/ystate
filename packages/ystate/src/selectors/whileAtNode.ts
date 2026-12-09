import { distinctUntilChanged, EMPTY, map, type Observable, switchMap } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * Runs `source$` only while the machine is at the node named `name`: it is
 * subscribed when the machine arrives there and unsubscribed when it
 * leaves. A self-loop keeps it running. For a machine whose states are the
 * `StateUnion` of its node map, including one whose node map is still a
 * type parameter, the name is checked against the node map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @param source$ - What runs while the machine is at the node.
 * @returns What `source$` emits while the machine is at the node.
 */
export function whileAtNode$<TNodes extends Record<string, NodeData>, TValue>(
  state$: Observable<StateUnion<TNodes>>,
  name: NodeName<TNodes>,
  source$: Observable<TValue>,
): Observable<TValue>
/**
 * Runs `source$` only while the machine is at the node named `name`, for any
 * other machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @param source$ - What runs while the machine is at the node.
 * @returns What `source$` emits while the machine is at the node.
 */
export function whileAtNode$<TNode extends RunningNode, TValue>(
  state$: Observable<TNode>,
  name: TNode['node'],
  source$: Observable<TValue>,
): Observable<TValue>
export function whileAtNode$<TValue>(state$: Observable<RunningNode>, name: string, source$: Observable<TValue>): Observable<TValue> {
  return state$.pipe(
    map((node) => node.node === name),
    distinctUntilChanged(),
    switchMap((atNode) => (atNode ? source$ : EMPTY)),
  )
}
