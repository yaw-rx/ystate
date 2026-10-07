import { Observable, type ObservedValueOf } from 'rxjs';
import { define } from './index.js';

/** `true` when A and B are the same type. */
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

/** Compiles only for `true`. */
const assertType = <T extends true>(): T | undefined => undefined;

const never$ = () => new Observable<never>();

const Heater = define({
  nodes: { off: {}, on: { watts: 0 } },
  edges: {
    turnOn: { from: 'off', to: 'on', on: 'power.next' },
    turnOff: { from: 'on', to: 'off', on: 'cut.next' },
  },
}).implement({
  power: { $: never$, next: () => ({ watts: 100 }) },
  cut: { $: never$, next: () => ({}) },
});

const Auth = define({
  nodes: { loggedOut: {}, loggedIn: { token: '' } },
  edges: { login: { from: 'loggedOut', to: 'loggedIn', on: 'auth.next' } },
}).implement({
  auth: { $: never$, next: () => ({ token: 't' }) },
});

const Receipt = define({
  nodes: { printing: {}, printed: { copies: 0 } },
  edges: { print: { from: 'printing', to: 'printed', on: 'print.next' } },
}).implement({
  print: { $: never$, next: () => ({ copies: 1 }) },
});

const Payment = define({
  nodes: { processing: {}, approved: { txId: '' } },
  deps: { auth: Auth, receipt: Receipt },
  edges: (refs) => ({
    approve: { from: 'processing', to: 'approved', on: 'process.next' },
    printReceipt: { from: 'approved', to: refs.receipt.nodes.printing, on: 'done.next' },
  }),
}).implement({
  process: { $: never$, next: () => ({ txId: 'tx' }) },
  done: { $: never$, next: () => ({}) },
});

const Basket = define({
  nodes: { empty: {}, hasItems: { items: [] as string[] } },
  deps: { auth: Auth, payment: Payment },
  edges: (refs) => ({
    add: { from: 'empty', to: 'hasItems', on: 'addItem.next' },
    checkout: { from: 'hasItems', to: refs.payment.nodes.processing, on: 'pay.next' },
  }),
}).implement({
  addItem: { $: never$, next: () => ({ items: ['apple'] }) },
  pay: { $: never$, next: () => ({}) },
});

describe('state$ types', () => {
  it('a machine with no deps emits exactly its own states', () => {
    const heater = Heater.close().start('off');
    type State = ObservedValueOf<typeof heater.state$>;
    assertType<Equals<State, { node: 'off'; data: {} } | { node: 'on'; data: { watts: number } }>>();
    heater.stop();
  });

  it('a machine with a unioned dep emits its namespaced states, transitively', () => {
    const auth = Auth.close().start('loggedOut');
    const basket = Basket.close().start('empty', { auth });
    type Node = ObservedValueOf<typeof basket.state$>['node'];
    assertType<Equals<Node,
      | 'empty' | 'hasItems'
      | 'payment.processing' | 'payment.approved'
      | 'payment.receipt.printing' | 'payment.receipt.printed'
    >>();
    basket.state$.subscribe((s) => {
      if (s.node === 'payment.approved') assertType<Equals<typeof s.data, { txId: string }>>();
      if (s.node === 'payment.receipt.printed') assertType<Equals<typeof s.data, { copies: number }>>();
      if (s.node === 'hasItems') {
        assertType<Equals<typeof s.data, { items: string[] }>>();
        // @ts-expect-error hasItems carries no txId
        void s.data.txId;
      }
      // @ts-expect-error auth is disjoint, so its nodes are not in the supergraph
      void (s.node === 'auth.loggedIn');
    }).unsubscribe();
    basket.stop();
    auth.stop();
  });

  it('runningMachines gives each namespace its own states', () => {
    const auth = Auth.close().start('loggedOut');
    const basket = Basket.close().start('empty', { auth });
    const { payment, auth: authView } = basket.runningMachines;
    assertType<Equals<typeof payment.kind, 'unioned'>>();
    assertType<Equals<ObservedValueOf<typeof payment.state$>['node'],
      'payment.processing' | 'payment.approved' | 'payment.receipt.printing' | 'payment.receipt.printed'
    >>();
    assertType<Equals<typeof authView.kind, 'disjoint'>>();
    assertType<Equals<ObservedValueOf<typeof authView.state$>,
      { node: 'loggedOut'; data: {} } | { node: 'loggedIn'; data: { token: string } }
    >>();
    basket.stop();
    auth.stop();
  });
});
