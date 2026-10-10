import { define } from '@yaw-rx/ystate';
import { Observable } from 'rxjs';
import { Payment } from './payment.js';

export const BasketBroken = define({
  nodes: {
    empty: {},
    hasItems: { items: [] as string[] },
  },
  deps: {
    payment: Payment,
  },
  edges: refs => ({
    add: { from: 'empty', to: 'hasItems', on: 'addItem.next' },
    bad: { from: 'browsing', to: 'empty', on: 'addItem.next' },
    checkout: { from: 'hasItems', to: refs.payment.nodes.refunded, on: 'addItem.next' },
  }),
}).implement({
  addItem: {
    $: () => new Observable(),
    next: () => ({}),
  },
});
