import { defer, filter, map, NEVER, Observable, type ObservedValueOf, ReplaySubject, Subject, switchMap, take } from 'rxjs';
import { define, type EdgeEventUnion, type StateUnion } from '../index.js';
import {
  isEdge,
  isNode,
  nodeData$,
  nodeDataOnEntry$,
  nodeDataOnExit$,
  nodeHas,
  nodeName$,
  nodeOnEntry$,
  nodeOnExit$,
  runOnceOnEntry$,
  timeAtNode$,
  whileAtNode$,
} from './index.js';

/** `true` when A and B are the same type. */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

/** Compiles only for `true`. */
const assertType = <T extends true>(): T | undefined => undefined;

/**
 * A door: closed, opening, open. Opening ends opened or jammed; knocking on
 * an open door is a self-loop.
 */
const DoorGraph = define({
  nodes: {
    closed: { opens: 0 },
    opening: { opens: 0 },
    open: { opens: 0, by: '' },
  },
  edges: {
    openRequested: { from: 'closed', to: 'opening', on: 'request.next' },
    opened: { from: 'opening', to: 'open', on: 'opened.next' },
    jammed: { from: 'opening', to: 'closed', on: 'jammed.next' },
    knocked: { from: 'open', to: 'open', on: 'knock.next' },
    shut: { from: 'open', to: 'closed', on: 'shut.next' },
  },
});

type DoorNode = StateUnion<typeof DoorGraph.nodes>;

/**
 * A running door, driven by subjects. Opening asks `answer$` once per entry
 * into `opening` (`runOnceOnEntry$`), and both of its outgoing transitions
 * listen to that one run; `runs` counts the runs.
 */
function startDoor() {
  const request$ = new Subject<void>();
  const knock$ = new Subject<string>();
  const shut$ = new Subject<void>();
  const answer$ = new Subject<'opened' | 'jammed'>();
  const started$ = new ReplaySubject<{ state$: Observable<DoorNode> }>(1);
  const state$ = started$.pipe(
    take(1),
    switchMap((machine) => machine.state$),
  );
  const runs = { count: 0 };
  const opener$ = runOnceOnEntry$(state$, 'opening', (data) =>
    defer(() => {
      runs.count++;
      return answer$.pipe(
        take(1),
        map((answer) => ({ answer, opens: data.opens + 1 })),
      );
    }),
  );
  const machine = DoorGraph.implement({
    request: { $: () => request$, next: (_request, _dest, source) => ({ opens: source.opens }) },
    opened: {
      $: () => opener$.pipe(filter(({ answer }) => answer === 'opened')),
      next: ({ opens }) => ({ opens, by: 'opener' }),
    },
    jammed: {
      $: () => opener$.pipe(filter(({ answer }) => answer === 'jammed')),
      next: ({ opens }) => ({ opens }),
    },
    knock: { $: () => knock$, next: (by, _dest, source) => ({ opens: source.opens, by }) },
    shut: { $: () => shut$, next: (_shut, _dest, source) => ({ opens: source.opens }) },
  })
    .close()
    .start('closed', undefined, { closed: { opens: 0 } });
  started$.next(machine);
  return { machine, request$, knock$, shut$, answer$, runs };
}

describe('isNode', () => {
  it('keeps the nodes with that name, typed as that node', () => {
    const nodes: DoorNode[] = [
      { node: 'closed', data: { opens: 0 } },
      { node: 'open', data: { opens: 1, by: 'a' } },
    ];
    const open = nodes.filter(isNode('open'));
    assertType<Equals<(typeof open)[number], Extract<DoorNode, { node: 'open' }>>>();
    expect(open).toEqual([{ node: 'open', data: { opens: 1, by: 'a' } }]);
  });
});

describe('nodeHas', () => {
  it('keeps the nodes whose data has the value in the field', () => {
    const nodes: DoorNode[] = [
      { node: 'open', data: { opens: 1, by: 'a' } },
      { node: 'open', data: { opens: 2, by: 'b' } },
      { node: 'closed', data: { opens: 2 } },
    ];
    expect(nodes.filter(nodeHas('opens', 2))).toEqual([
      { node: 'open', data: { opens: 2, by: 'b' } },
      { node: 'closed', data: { opens: 2 } },
    ]);
  });

  it('types the field as the value', () => {
    const nodes = [{ node: 'n', data: { answer: 'yes' as 'yes' | 'no' } }];
    const yes = nodes.filter(nodeHas('answer', 'yes'));
    assertType<Equals<(typeof yes)[number]['data']['answer'], 'yes'>>();
    expect(yes).toHaveLength(1);
  });
});

describe('isEdge', () => {
  it('keeps the firings of the edge with that name, typed as them', () => {
    const door = startDoor();
    const fired: { edge: 'opened'; from: string; to: string }[] = [];
    door.machine.event$.pipe(filter(isEdge('opened'))).subscribe((event) => {
      assertType<Equals<(typeof event)['edge'], 'opened'>>();
      fired.push(event);
    });
    door.request$.next();
    door.answer$.next('opened');
    expect(fired).toEqual([{ edge: 'opened', from: 'opening', to: 'open' }]);
    door.machine.stop();
  });
});

describe('nodeOnEntry$ and nodeDataOnEntry$', () => {
  it('give a transition the node it was subscribed for, not the one being left', () => {
    const request$ = new Subject<void>();
    const entered: string[] = [];
    const started$ = new ReplaySubject<{ state$: Observable<DoorNode> }>(1);
    const state$ = started$.pipe(
      take(1),
      switchMap((machine) => machine.state$),
    );
    const machine = DoorGraph.implement({
      request: { $: () => request$, next: (_request, _dest, source) => ({ opens: source.opens }) },
      opened: {
        $: () =>
          nodeOnEntry$(state$).pipe(
            switchMap((node) => {
              entered.push(node.node);
              return NEVER;
            }),
          ),
        next: () => ({ opens: 0, by: '' }),
      },
      jammed: {
        $: () =>
          nodeDataOnEntry$(state$, 'opening').pipe(
            switchMap((data) => {
              entered.push(`opening, opens ${data.opens}`);
              return NEVER;
            }),
          ),
        next: () => ({ opens: 0 }),
      },
      knock: { $: () => NEVER, next: () => ({ opens: 0, by: '' }) },
      shut: { $: () => NEVER, next: () => ({ opens: 0 }) },
    })
      .close()
      .start('closed', undefined, { closed: { opens: 7 } });
    started$.next(machine);

    request$.next();
    expect(entered).toEqual(['opening', 'opening, opens 7']);
    machine.stop();
  });
});

describe('runOnceOnEntry$', () => {
  it('runs once per entry, however many outgoing transitions listen', () => {
    const door = startDoor();
    door.request$.next();
    expect(door.runs.count).toBe(1);
    door.answer$.next('jammed');
    door.request$.next();
    expect(door.runs.count).toBe(2);
    door.machine.stop();
  });

  it('gives the one result to the transition it is for', () => {
    const door = startDoor();
    const nodes: DoorNode[] = [];
    door.machine.state$.subscribe((node) => nodes.push(node));
    door.request$.next();
    door.answer$.next('opened');
    expect(nodes.at(-1)).toEqual({ node: 'open', data: { opens: 1, by: 'opener' } });
    door.machine.stop();
  });
});

describe('nodeData$', () => {
  it("gives the node's data every time the machine is at it, a self-loop's included", () => {
    const door = startDoor();
    const seen: unknown[] = [];
    nodeData$(door.machine.state$, 'open').subscribe((data) => seen.push(data));
    door.request$.next();
    door.answer$.next('opened');
    door.knock$.next('a');
    door.knock$.next('b');
    expect(seen).toEqual([
      { opens: 1, by: 'opener' },
      { opens: 1, by: 'a' },
      { opens: 1, by: 'b' },
    ]);
    door.machine.stop();
  });
});

describe('nodeOnExit$ and nodeDataOnExit$', () => {
  it('give each node the machine leaves', () => {
    const door = startDoor();
    const left: string[] = [];
    const leftOpening: unknown[] = [];
    nodeOnExit$(door.machine.state$).subscribe(({ node }) => left.push(node));
    nodeDataOnExit$(door.machine.state$, 'opening').subscribe((data) => leftOpening.push(data));
    door.request$.next();
    door.answer$.next('opened');
    door.knock$.next('a');
    expect(left).toEqual(['closed', 'opening', 'open']);
    expect(leftOpening).toEqual([{ opens: 0 }]);
    door.machine.stop();
  });
});

describe('whileAtNode$', () => {
  it('runs the source only while the machine is at the node, and keeps it through a self-loop', () => {
    const door = startDoor();
    const source = { subscriptions: 0, active: false };
    const source$ = new Observable<never>(() => {
      source.subscriptions++;
      source.active = true;
      return () => {
        source.active = false;
      };
    });
    const running = whileAtNode$(door.machine.state$, 'open', source$).subscribe();
    expect(source.active).toBe(false);

    door.request$.next();
    door.answer$.next('opened');
    expect(source).toEqual({ subscriptions: 1, active: true });
    door.knock$.next('a');
    expect(source).toEqual({ subscriptions: 1, active: true });
    door.shut$.next();
    expect(source).toEqual({ subscriptions: 1, active: false });
    door.request$.next();
    door.answer$.next('opened');
    expect(source).toEqual({ subscriptions: 2, active: true });
    running.unsubscribe();
    door.machine.stop();
  });
});

describe('timeAtNode$', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('counts the ms at the node, from 0 again on each entry', () => {
    const door = startDoor();
    const times: number[] = [];
    const counting = timeAtNode$(door.machine.state$, 100).subscribe((ms) => times.push(ms));
    jest.advanceTimersByTime(250);
    expect(times).toEqual([0, 100, 200]);
    door.request$.next();
    jest.advanceTimersByTime(100);
    expect(times).toEqual([0, 100, 200, 0, 100]);
    counting.unsubscribe();
    door.machine.stop();
  });
});

describe('nodeName$', () => {
  it("gives the node's name only when it changes: a self-loop does not emit", () => {
    const door = startDoor();
    const names: string[] = [];
    nodeName$(door.machine.state$).subscribe((name) => names.push(name));
    door.request$.next();
    door.answer$.next('opened');
    door.knock$.next('a');
    door.knock$.next('b');
    door.shut$.next();
    expect(names).toEqual(['closed', 'opening', 'open', 'closed']);
    door.machine.stop();
  });
});

describe('the graph forms, for a graph whose node map is a type parameter', () => {
  /** The nodes a shared shape spreads into every graph built on it. */
  type ShapeNodes = {
    waitingToRetry: { url: string; failedChecks: number; answer: string };
    ready: { url: string; answer: string };
  };
  /** The edges the shape spreads. */
  type ShapeEdges = { retryStarted: { from: 'waitingToRetry'; to: 'ready'; on: 'retryDue.next' } };

  /**
   * A spread generic over its host graph, every node of which carries an
   * `answer`, reading the host through the graph forms.
   */
  function spread<TNodes extends ShapeNodes & { [N in keyof TNodes]: { answer: string } }, TEdges extends ShapeEdges>(
    state$: Observable<StateUnion<TNodes>>,
    event$: Observable<EdgeEventUnion<'', TNodes, TEdges>>,
  ) {
    const retrying$ = state$.pipe(
      filter(isNode<TNodes, 'waitingToRetry'>('waitingToRetry')),
      map((node) => node.data.failedChecks),
    );
    const answered$ = state$.pipe(
      filter(nodeHas<TNodes, 'answer', 'yes'>('answer', 'yes')),
      map((node) => node.data.answer),
    );
    const retried$ = event$.pipe(filter(isEdge<TNodes, TEdges, 'retryStarted'>('retryStarted')));
    const waiting$ = nodeDataOnEntry$(state$, 'waitingToRetry');
    assertType<Equals<ObservedValueOf<typeof retrying$>, number>>();
    assertType<Equals<ObservedValueOf<typeof answered$>, 'yes'>>();
    retried$.subscribe((event) => {
      const from: 'waitingToRetry' = event.from;
      const to: 'ready' = event.to;
      return [from, to];
    }).unsubscribe();
    waiting$.subscribe((data) => {
      const failedChecks: number = data.failedChecks;
      return failedChecks;
    }).unsubscribe();
    // @ts-expect-error a node the graph does not have
    isNode<TNodes, 'notANode'>('notANode');
    // @ts-expect-error a field the node does not have
    state$.pipe(filter(isNode<TNodes, 'ready'>('ready')), map((node) => node.data.failedChecks));
    // @ts-expect-error an edge the graph does not have
    isEdge<TNodes, TEdges, 'notAnEdge'>('notAnEdge');
    // @ts-expect-error a field not every node has
    nodeHas<TNodes, 'failedChecks', 1>('failedChecks', 1);
    return { retrying$, answered$, retried$, waiting$ };
  }

  it('types and filters a host graph through the spread', () => {
    const fail$ = new Subject<number>();
    const retry$ = new Subject<void>();
    const machine = define({
      nodes: {
        waitingToRetry: { url: '', failedChecks: 0, answer: '' },
        ready: { url: '', answer: '' },
      },
      edges: {
        retryStarted: { from: 'waitingToRetry', to: 'ready', on: 'retryDue.next' },
        failed: { from: 'ready', to: 'waitingToRetry', on: 'fail.next' },
      },
    })
      .implement({
        retryDue: { $: () => retry$, next: (_retry, _dest, source) => ({ url: source.url, answer: 'yes' }) },
        fail: { $: () => fail$, next: (failedChecks, _dest, source) => ({ url: source.url, failedChecks, answer: 'no' }) },
      })
      .close()
      .start('ready', undefined, { ready: { url: 'u', answer: 'no' } });
    const { retrying$, answered$, retried$, waiting$ } = spread(machine.state$, machine.event$);
    const seen: unknown[] = [];
    retrying$.subscribe((failedChecks) => seen.push(failedChecks));
    answered$.subscribe((answer) => seen.push(answer));
    retried$.subscribe((event) => seen.push(event));
    waiting$.subscribe((data) => seen.push(data));
    fail$.next(3);
    retry$.next();
    expect(seen).toEqual([
      3,
      { url: 'u', failedChecks: 3, answer: 'no' },
      { edge: 'retryStarted', from: 'waitingToRetry', to: 'ready' },
      'yes',
    ]);
    machine.stop();
  });

  it('leaves a concrete graph on the first signature', () => {
    // @ts-expect-error no graph form without its type arguments
    isNode<'ready'>();
    const nodes: StateUnion<ShapeNodes>[] = [{ node: 'ready', data: { url: 'u', answer: 'yes' } }];
    const ready = nodes.filter(isNode('ready'));
    assertType<Equals<(typeof ready)[number], { node: 'ready'; data: { url: string; answer: string } }>>();
    expect(ready).toEqual(nodes);
  });
});
