import { filter, type MonoTypeOperatorFunction, type Observable, takeUntil } from 'rxjs'
import type { MachineStatus } from '../machine.js'

/**
 * Completes a stream when the machine stops running: stopped from outside,
 * completed at a terminal node, or errored. For a stream a machine hands
 * out beside itself, so it ends with the machine.
 *
 * @param machine - The running machine.
 * @returns The operator.
 */
export const untilStopped = <T>(machine: { status$: Observable<MachineStatus> }): MonoTypeOperatorFunction<T> =>
  takeUntil(machine.status$.pipe(filter((status) => status !== 'running')))
