import { define } from '@yaw-rx/ystate';
import { Subject, timer, mergeMap, throwError, of, EMPTY, withLatestFrom, map } from 'rxjs';
import { Auth } from './auth.js';

const simulatePayment = () => timer(3000).pipe(
  mergeMap(() => {
    const r = Math.random();
    if (r > 0.3) return of({ txId: `tx_${Date.now()}` });
    if (r > 0.1) return throwError(() => new Error('card declined'));
    return EMPTY;
  }),
);

export interface Card { number: string; expiry: string; cvc: string }
export const payRequest = new Subject<Card>();
export const resetRequest = new Subject<void>();

export const Payment = define({
  nodes: {
    checkout: {},
    notLoggedIn: {},
    processing: { orderId: null as string | null, card: null as Card | null },
    approved: { confirmedAt: 0, txId: '' },
    declined: { reason: '' },
    stalled: { orderId: null as string | null },
  },
  deps: {
    auth: Auth,
  },
  edges: {
    pay: { from: 'checkout', to: 'processing', on: 'pay.next' },
    payBlocked: { from: 'checkout', to: 'notLoggedIn', on: 'pay.error' },
    dismiss: { from: 'notLoggedIn', to: 'checkout', on: 'dismiss.complete' },
    approve: { from: 'processing', to: 'approved', on: 'process.next' },
    decline: { from: 'processing', to: 'declined', on: 'process.error' },
    stall: { from: 'processing', to: 'stalled', on: 'process.complete' },
    resetDeclined: { from: 'declined', to: 'processing', on: 'reset.next' },
    resetStalled: { from: 'stalled', to: 'processing', on: 'reset.next' },
  },
}).implement({
  pay: {
    $: deps => payRequest.pipe(
      withLatestFrom(deps.auth.state$),
      map(([card, auth]) => {
        if (auth.node !== 'authenticated') throw new Error('not logged in');
        return card;
      })),
    next: (card: Card) => ({ orderId: `ORD-${Date.now()}`, card }),
    error: () => ({}),
  },
  dismiss: {
    $: () => EMPTY,
    next: () => ({}),
    complete: () => ({}),
  },
  process: {
    $: () => simulatePayment(),
    next: result => ({ confirmedAt: Date.now(), txId: result.txId }),
    error: err => ({ reason: String(err) }),
    complete: (_result, _dest, source) => ({ orderId: source.orderId }),
  },
  reset: {
    $: () => resetRequest,
    next: () => ({ orderId: null, card: null }),
  },
});
