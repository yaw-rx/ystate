import type { OperatorFunction, Observable } from 'rxjs'
import type { RunningNode } from '../selectors/runningNode.js'
import { whileAtNode$ } from '../selectors/whileAtNode.js'

/**
 * Runs the source only while the machine is at the node named `name`: the
 * pipeable form of `whileAtNode$`, as `source$.pipe(whileAtNode(state$,
 * name))`.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The operator.
 */
export const whileAtNode =
  <T, TNode extends RunningNode = RunningNode>(state$: Observable<TNode>, name: TNode['node']): OperatorFunction<T, T> =>
  (source$) =>
    whileAtNode$(state$, name, source$)
