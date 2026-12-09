import type { OperatorFunction, Observable } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from '../selectors/runningNode.js'
import { whileAtNode$ } from '../selectors/whileAtNode.js'

/**
 * Runs the source only while the machine is at the node named `name`: the
 * pipeable form of `whileAtNode$`, as `source$.pipe(whileAtNode(state$,
 * name))`. For a machine whose states are the `StateUnion` of its node map,
 * including one whose node map is still a type parameter, the name is
 * checked against the node map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export function whileAtNode<T, TNodes extends Record<string, NodeData>>(
  state$: Observable<StateUnion<TNodes>>,
  name: NodeName<TNodes>,
): OperatorFunction<T, T>
/**
 * Runs the source only while the machine is at the node named `name`, for
 * any other machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export function whileAtNode<T, TNode extends RunningNode = RunningNode>(
  state$: Observable<TNode>,
  name: TNode['node'],
): OperatorFunction<T, T>
export function whileAtNode<T>(state$: Observable<RunningNode>, name: string): OperatorFunction<T, T> {
  return (source$) => whileAtNode$(state$, name, source$)
}
