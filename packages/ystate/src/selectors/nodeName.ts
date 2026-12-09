import { distinctUntilChanged, map, type Observable } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from './runningNode.js'

/**
 * The name of the node the machine is at, each time it changes: a
 * self-loop, which stays at the same node, does not emit. For a machine
 * whose states are the `StateUnion` of its node map, including one whose
 * node map is still a type parameter, the name is one of the node map's.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node's name, each time it changes.
 */
export function nodeName$<TNodes extends Record<string, NodeData>>(state$: Observable<StateUnion<TNodes>>): Observable<NodeName<TNodes>>
/**
 * The name of the node the machine is at, each time it changes, for any
 * other machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node's name, each time it changes.
 */
export function nodeName$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode['node']>
export function nodeName$(state$: Observable<RunningNode>): Observable<string> {
  return state$.pipe(
    map((node) => node.node),
    distinctUntilChanged(),
  )
}
