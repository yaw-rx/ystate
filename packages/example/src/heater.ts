import { define } from '@yaw-rx/ystate';
import { BehaviorSubject, Subject, filter } from 'rxjs';

export const temperature$ = new BehaviorSubject(10);
export const turnOnSignal = new Subject<void>();
export const turnOffSignal = new Subject<void>();
export const upperLimitT$ = new BehaviorSubject(26);
export const lowerLimitT$ = new BehaviorSubject(23);

export const Heater = define({
  nodes: {
    on: {},
    off: {},
    power: {},
    idle: {},
  },
  edges: {
    turnOn: { from: 'off', to: 'on', on: 'onSignal.next' },
    onToPower: { from: 'on', to: 'power', on: 'belowLowerLimit.next' },
    onToIdle: { from: 'on', to: 'idle', on: 'atOrAboveLowerLimit.next' },
    powerToIdle: { from: 'power', to: 'idle', on: 'aboveUpperLimit.next' },
    idleToPower: { from: 'idle', to: 'power', on: 'belowLowerLimit.next' },
    powerToOff: { from: 'power', to: 'off', on: 'offSignal.next' },
    idleToOff: { from: 'idle', to: 'off', on: 'offSignal.next' },
  },
}).implement({
  onSignal: { $: () => turnOnSignal, next: () => ({}) },
  offSignal: { $: () => turnOffSignal, next: () => ({}) },
  atOrAboveLowerLimit: {
    $: () => temperature$.pipe(filter(T => T >= lowerLimitT$.value)),
    next: () => ({}),
  },
  belowLowerLimit: {
    $: () => temperature$.pipe(filter(T => T < lowerLimitT$.value)),
    next: () => ({}),
  },
  aboveUpperLimit: {
    $: () => temperature$.pipe(filter(T => T > upperLimitT$.value)),
    next: () => ({}),
  },
});
