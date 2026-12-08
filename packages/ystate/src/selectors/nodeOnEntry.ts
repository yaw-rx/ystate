import { filter, Observable, take } from 'rxjs'
import type { RunningNode } from './runningNode.js'

/**
 * The node the machine enters next, once: for a transition's `$` to read
 * the node it was subscribed for.
 *
 * The runtime subscribes the entered node's `$` before it emits the node on
 * `state$`, so while a `$` subscribes, `state$` replays the node being left,
 * or nothing while the machine starts. The first node after that is the one
 * entered, a self-loop's included. Each `$` is subscribed afresh on each
 * entry, so each entry gives its own node.
 *
 * @param state$ - The machine's `state$`.
 * @returns The node entered, once.
 */
export function nodeOnEntry$<TNode extends RunningNode>(state$: Observable<TNode>): Observable<TNode> {
  return new Observable<TNode>((subscriber) => {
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
