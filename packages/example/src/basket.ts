import { define } from '@yaw-rx/ystate';
import { Subject, timer, mergeMap, throwError, of } from 'rxjs';
import { Auth } from './auth.js';
import { Payment } from './payment.js';

const simulateAddItem = () => timer(500).pipe(
  mergeMap(() => Math.random() > 0.1
    ? of({ itemId: `item-${Date.now()}` })
    : throwError(() => new Error('item out of stock'))),
);
const simulateItemConfirmation = () => timer(1000);

export const addItemRequest = new Subject<void>();
export const checkoutRequest = new Subject<void>();

export const Basket = define({
  nodes: {
    empty: {},
    addingItem: { itemId: '' },
    hasItems: { items: [] as string[] },
    addFailed: { error: '', items: [] as string[] },
  },
  deps: {
    auth: Auth,
    payment: Payment,
  },
  edges: refs => ({
    addFromEmpty: { from: 'empty', to: 'addingItem', on: 'addItem.next' },
    addFromHasItems: { from: 'hasItems', to: 'addingItem', on: 'addItem.next' },
    retryAdd: { from: 'addFailed', to: 'addingItem', on: 'addItem.next' },
    addErrorFromEmpty: { from: 'empty', to: 'addFailed', on: 'addItem.error' },
    addErrorFromHasItems: { from: 'hasItems', to: 'addFailed', on: 'addItem.error' },
    addErrorFromFailed: { from: 'addFailed', to: 'addFailed', on: 'addItem.error' },
    added: { from: 'addingItem', to: 'hasItems', on: 'itemAdded.next' },
    checkout: { from: 'hasItems', to: refs.payment.nodes.checkout, on: 'checkout.next' },
  }),
}).implement({
  addItem: {
    $: () => addItemRequest.pipe(mergeMap(() => simulateAddItem())),
    next: (result, _dest, _source, edge) => ({ itemId: `${result.itemId}-via-${edge}` }),
    error: (err, dest, _source, edge) => ({ error: `${edge}: ${String(err)}`, items: dest.items }),
  },
  itemAdded: {
    $: () => simulateItemConfirmation(),
    next: (_result, dest, source) => ({ items: [...dest.items, source.itemId] }),
  },
  checkout: {
    $: () => checkoutRequest,
    next: () => ({}),
  },
});
