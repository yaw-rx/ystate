import { merge, NEVER, Observable, share, Subject } from 'rxjs';
import { define } from '../index.js';
import { heldAcrossTransitions, untilNodeLeft, untilStopped, whileAtNode } from './index.js';

/** A light: off, on; dimming a light that is on is a self-loop; breaking it is terminal. */
const LightGraph = define({
  nodes: { off: {}, on: { level: 0 }, broken: {} },
  edges: {
    switchedOn: { from: 'off', to: 'on', on: 'switchOn.next' },
    dimmed: { from: 'on', to: 'on', on: 'dim.next' },
    switchedOff: { from: 'on', to: 'off', on: 'switchOff.next' },
    broke: { from: 'off', to: 'broken', on: 'break.next' },
  },
});

/** A stream that counts its subscriptions and says whether it is subscribed now. */
function watchedSource() {
  const source = { subscriptions: 0, active: false };
  const source$ = new Observable<never>(() => {
    source.subscriptions++;
    source.active = true;
    return () => {
      source.active = false;
    };
  });
  return { source, source$ };
}

/**
 * A running light, driven by subjects. `held$` is subscribed by the `$` of
 * both `off` and `on`, so it is in use across every transition between them.
 */
function startLight(held$: Observable<never> = NEVER) {
  const switchOn$ = new Subject<void>();
  const dim$ = new Subject<number>();
  const switchOff$ = new Subject<void>();
  const break$ = new Subject<void>();
  const machine = LightGraph.implement({
    switchOn: { $: () => merge(held$, switchOn$), next: () => ({ level: 100 }) },
    dim: { $: () => merge(held$, dim$), next: (level) => ({ level }) },
    switchOff: { $: () => merge(held$, switchOff$), next: () => ({}) },
    break: { $: () => break$, next: () => ({}) },
  })
    .close()
    .start('off');
  return { machine, switchOn$, dim$, switchOff$, break$ };
}

describe('heldAcrossTransitions', () => {
  it('keeps a stream subscribed while the machine transitions between nodes whose transitions use it', () => {
    const { source, source$ } = watchedSource();
    const light = startLight(source$.pipe(heldAcrossTransitions()));
    expect(source.subscriptions).toBe(1);
    light.switchOn$.next();
    light.switchOff$.next();
    light.switchOn$.next();
    expect(source).toEqual({ subscriptions: 1, active: true });
    light.machine.stop();
  });

  it('where a plain share restarts it on every transition', () => {
    const { source, source$ } = watchedSource();
    const light = startLight(source$.pipe(share()));
    light.switchOn$.next();
    light.switchOff$.next();
    expect(source.subscriptions).toBe(3);
    light.machine.stop();
  });

  it('with replayLatest, gives a new subscriber the latest value', () => {
    const values$ = new Subject<number>();
    const held$ = values$.pipe(heldAcrossTransitions<number>({ replayLatest: true }));
    const first: number[] = [];
    const late: number[] = [];
    const firstSubscription = held$.subscribe((value) => first.push(value));
    values$.next(1);
    const lateSubscription = held$.subscribe((value) => late.push(value));
    expect(first).toEqual([1]);
    expect(late).toEqual([1]);
    firstSubscription.unsubscribe();
    lateSubscription.unsubscribe();
  });
});

describe('untilStopped', () => {
  it('completes a stream when the machine is stopped from outside', () => {
    const light = startLight();
    const ended = { completed: false };
    NEVER.pipe(untilStopped(light.machine)).subscribe({ complete: () => (ended.completed = true) });
    expect(ended.completed).toBe(false);
    light.machine.stop();
    expect(ended.completed).toBe(true);
  });

  it('completes a stream when the machine reaches a terminal node', () => {
    const light = startLight();
    const ended = { completed: false };
    NEVER.pipe(untilStopped(light.machine)).subscribe({ complete: () => (ended.completed = true) });
    light.break$.next();
    expect(ended.completed).toBe(true);
  });
});

describe('untilNodeLeft', () => {
  it('completes a stream when the machine leaves the node, and not on a self-loop', () => {
    const light = startLight();
    light.switchOn$.next();
    const ended = { completed: false };
    NEVER.pipe(untilNodeLeft(light.machine.state$, 'on')).subscribe({ complete: () => (ended.completed = true) });
    light.dim$.next(50);
    expect(ended.completed).toBe(false);
    light.switchOff$.next();
    expect(ended.completed).toBe(true);
    light.machine.stop();
  });

  it('completes at once when the machine is not at the node', () => {
    const light = startLight();
    const ended = { completed: false };
    NEVER.pipe(untilNodeLeft(light.machine.state$, 'on')).subscribe({ complete: () => (ended.completed = true) });
    expect(ended.completed).toBe(true);
    light.machine.stop();
  });

  it("completes when the machine's state$ ends while it is still at the node", () => {
    const light = startLight();
    light.switchOn$.next();
    const ended = { completed: false };
    NEVER.pipe(untilNodeLeft(light.machine.state$, 'on')).subscribe({ complete: () => (ended.completed = true) });
    light.machine.stop();
    expect(ended.completed).toBe(true);
  });
});

describe('whileAtNode', () => {
  it('runs the source only while the machine is at the node, as an operator', () => {
    const light = startLight();
    const { source, source$ } = watchedSource();
    const running = source$.pipe(whileAtNode(light.machine.state$, 'on')).subscribe();
    expect(source.active).toBe(false);
    light.switchOn$.next();
    expect(source).toEqual({ subscriptions: 1, active: true });
    light.dim$.next(50);
    expect(source).toEqual({ subscriptions: 1, active: true });
    light.switchOff$.next();
    expect(source).toEqual({ subscriptions: 1, active: false });
    running.unsubscribe();
    light.machine.stop();
  });
});
