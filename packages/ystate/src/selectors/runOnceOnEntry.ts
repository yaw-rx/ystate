import { type Observable, share, switchMap } from 'rxjs'
import { nodeDataOnEntry$ } from './nodeDataOnEntry.js'
import type { RunningNode } from './runningNode.js'

/**
 * Runs `run` once each time the machine enters the node named `name`, with
 * that node's data, and gives its result to everything listening: the
 * node's outgoing transitions each subscribe their own `$`, and all of them
 * share that one run.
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
): Observable<TResult> {
  return nodeDataOnEntry$(state$, name).pipe(switchMap(run), share())
}
