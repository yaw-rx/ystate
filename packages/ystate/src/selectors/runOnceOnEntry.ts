import { type Observable, share, switchMap } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { NodeState, StateUnion } from '../transitions.js'
import { nodeDataOnEntry$ } from './nodeDataOnEntry.js'
import type { RunningNode } from './runningNode.js'

/**
 * Runs `run` once each time the machine enters the node named `name`, with
 * that node's data, and gives its result to everything listening: the
 * node's outgoing transitions each subscribe their own `$`, and all of them
 * share that one run. For a machine whose states are the `StateUnion` of its
 * node map, including one whose node map is still a type parameter, `run` is
 * given the node's data typed through the node map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @param run - What runs on entry, given the node's data.
 * @returns What `run` emits, per entry into the node.
 */
export function runOnceOnEntry$<TNodes extends Record<string, NodeData>, TName extends NodeName<TNodes>, TResult>(
  state$: Observable<StateUnion<TNodes>>,
  name: TName,
  run: (data: NodeState<TNodes, TName>['data']) => Observable<TResult>,
): Observable<TResult>
/**
 * Runs `run` once each time the machine enters the node named `name`, for
 * any other machine's states, such as a supergraph's: `run` is given the
 * node's data typed as that node's in the states.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @param run - What runs on entry, given the node's data.
 * @returns What `run` emits, per entry into the node.
 */
export function runOnceOnEntry$<TNode extends RunningNode, TName extends TNode['node'], TResult>(
  state$: Observable<TNode>,
  name: TName,
  run: (data: Extract<TNode, { node: TName }>['data']) => Observable<TResult>,
): Observable<TResult>
export function runOnceOnEntry$<TResult>(
  state$: Observable<RunningNode>,
  name: string,
  run: (data: NodeData) => Observable<TResult>,
): Observable<TResult> {
  return nodeDataOnEntry$(state$, name).pipe(switchMap(run), share())
}
