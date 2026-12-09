import { defaultIfEmpty, filter, type MonoTypeOperatorFunction, type Observable, takeUntil } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { StateUnion } from '../transitions.js'
import type { RunningNode } from '../selectors/runningNode.js'

/**
 * Completes a stream when the machine leaves the node named `name`, or at
 * once when it is not at that node; also when the machine's `state$` ends
 * while it is still there. A self-loop does not leave the node. For a
 * machine whose states are the `StateUnion` of its node map, including one
 * whose node map is still a type parameter, the name is checked against the
 * node map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export function untilNodeLeft<T, TNodes extends Record<string, NodeData>>(
  state$: Observable<StateUnion<TNodes>>,
  name: NodeName<TNodes>,
): MonoTypeOperatorFunction<T>
/**
 * Completes a stream when the machine leaves the node named `name`, for any
 * other machine's states, such as a supergraph's.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export function untilNodeLeft<T, TNode extends RunningNode = RunningNode>(
  state$: Observable<TNode>,
  name: TNode['node'],
): MonoTypeOperatorFunction<T>
export function untilNodeLeft<T>(state$: Observable<RunningNode>, name: string): MonoTypeOperatorFunction<T> {
  return takeUntil(
    state$.pipe(
      filter((node) => node.node !== name),
      defaultIfEmpty(undefined),
    ),
  )
}
