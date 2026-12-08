import { distinctUntilChanged, EMPTY, map, type Observable, switchMap } from 'rxjs'
import type { RunningNode } from './runningNode.js'

/**
 * Runs `source$` only while the machine is at the node named `name`: it is
 * subscribed when the machine arrives there and unsubscribed when it
 * leaves. A self-loop keeps it running.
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
): Observable<TValue> {
  return state$.pipe(
    map((node) => node.node === name),
    distinctUntilChanged(),
    switchMap((atNode) => (atNode ? source$ : EMPTY)),
  )
}
