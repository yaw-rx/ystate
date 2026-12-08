import { defaultIfEmpty, filter, type MonoTypeOperatorFunction, type Observable, takeUntil } from 'rxjs'
import type { RunningNode } from '../selectors/runningNode.js'

/**
 * Completes a stream when the machine leaves the node named `name`, or at
 * once when it is not at that node; also when the machine's `state$` ends
 * while it is still there. A self-loop does not leave the node.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export const untilNodeLeft = <T, TNode extends RunningNode = RunningNode>(
  state$: Observable<TNode>,
  name: TNode['node'],
): MonoTypeOperatorFunction<T> =>
  takeUntil(
    state$.pipe(
      filter((node) => node.node !== name),
      defaultIfEmpty(undefined),
    ),
  )
