import { type MonoTypeOperatorFunction, ReplaySubject, share, Subject, timer } from 'rxjs'

/**
 * Shares a stream among a machine's `$` and keeps it subscribed while the
 * machine transitions from one node to the next: the runtime unsubscribes
 * the left node's `$` and subscribes the entered node's in one tick, so the
 * stream ends only when no `$` holds it after that tick.
 *
 * @param options - `replayLatest`: a new subscriber gets the latest value
 *   (default: no; a stream of events must not replay one into the `$` its
 *   own transition just resubscribed).
 * @returns The operator.
 */
export const heldAcrossTransitions = <T>({ replayLatest = false }: { replayLatest?: boolean } = {}): MonoTypeOperatorFunction<T> =>
  share<T>({
    connector: () => (replayLatest ? new ReplaySubject<T>(1) : new Subject<T>()),
    resetOnRefCountZero: () => timer(0),
  })
