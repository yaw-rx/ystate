import { Observable, type ObservedValueOf, Subject } from 'rxjs';
import { define, type IncidenceGraphSetMixin, type NodeData, type Widen } from './index.js';

/** `true` when A and B are the same type. */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

/** Compiles only for `true`. */
const assertType = <T extends true>(): T | undefined => undefined;

const never$ = () => new Observable<never>();

describe('event$ is typed by the graph', () => {
  const Light = define({
    nodes: { off: {}, on: {} },
    edges: {
      switchedOn: { from: 'off', to: 'on', on: 'switchOn.next' },
      switchedOff: { from: 'on', to: 'off', on: 'switchOff.next' },
    },
  }).implement({
    switchOn: { $: never$, next: () => ({}) },
    switchOff: { $: never$, next: () => ({}) },
  });

  it("names each event by the graph's edges and nodes", () => {
    const machine = Light.close().start('off');
    type Event = ObservedValueOf<typeof machine.event$>;
    assertType<
      Equals<Event, { edge: 'switchedOn'; from: 'off'; to: 'on' } | { edge: 'switchedOff'; from: 'on'; to: 'off' }>
    >();
    machine.stop();
  });

  it('emits the names its type says', () => {
    const switchOn$ = new Subject<void>();
    const machine = define({
      nodes: { off: {}, on: {} },
      edges: { switchedOn: { from: 'off', to: 'on', on: 'switchOn.next' } },
    })
      .implement({ switchOn: { $: () => switchOn$, next: () => ({}) } })
      .close()
      .start('off');
    const events: ObservedValueOf<typeof machine.event$>[] = [];
    machine.event$.subscribe((event) => events.push(event));
    switchOn$.next();
    expect(events).toEqual([{ edge: 'switchedOn', from: 'off', to: 'on' }]);
  });

  it("names a unioned dep's events by its namespace, as the runtime does", () => {
    const Receipt = define({
      nodes: { printing: {}, printed: {} },
      edges: { print: { from: 'printing', to: 'printed', on: 'print.next' } },
    }).implement({ print: { $: never$, next: () => ({}) } });
    const Payment = define({
      nodes: { paying: {} },
      deps: { receipt: Receipt },
      edges: (refs) => ({ paid: { from: 'paying', to: refs.receipt.nodes.printing, on: 'pay.next' } }),
    }).implement({ pay: { $: never$, next: () => ({}) } });
    const machine = Payment.close().start('paying');
    type Event = ObservedValueOf<typeof machine.event$>;
    assertType<
      Equals<
        Event,
        | { edge: 'paid'; from: 'paying'; to: 'receipt.printing' }
        | { edge: 'receipt.print'; from: 'receipt.printing'; to: 'receipt.printed' }
      >
    >();
    machine.stop();
  });
});

describe('Widen', () => {
  it('widens literals, and keeps an array readonly when it is', () => {
    assertType<Equals<Widen<'a'>, string>>();
    assertType<Equals<Widen<0>, number>>();
    assertType<Equals<Widen<string[]>, string[]>>();
    assertType<Equals<Widen<readonly 'a'[]>, readonly string[]>>();
    assertType<Equals<Widen<{ list: readonly 0[] }>, { list: readonly number[] }>>();
  });
});

describe('a graph whose data is generic', () => {
  /** A graph shape for any data: loading, then ready with the value. */
  const shapeOf = <TData extends NodeData>(data: TData) => ({
    nodes: { loading: { ...data }, ready: { ...data } },
    edges: { loaded: { from: 'loading', to: 'ready', on: 'load.next' } } as const,
  });
  type Shape<TData extends NodeData> = ReturnType<typeof shapeOf<TData>>;

  /** Implements and starts any such graph, generic over its data, with no casts. */
  function startShape<TData extends NodeData>(
    graph: IncidenceGraphSetMixin<Shape<TData>['nodes'], Shape<TData>['edges']>,
    value$: Observable<TData>,
    start: TData,
  ) {
    return graph
      .implement({ load: { $: () => value$, next: (value: TData) => value } })
      .close()
      .start('loading', undefined, { loading: start });
  }

  it('implements and starts with the data as written, and runs', () => {
    const value$ = new Subject<{ count: number }>();
    const machine = startShape(define(shapeOf({ count: 0 })), value$, { count: 1 });
    const nodes: { node: string; data: NodeData }[] = [];
    machine.state$.subscribe((node) => nodes.push(node));
    value$.next({ count: 2 });
    expect(nodes).toEqual([
      { node: 'loading', data: { count: 1 } },
      { node: 'ready', data: { count: 2 } },
    ]);
  });
});
