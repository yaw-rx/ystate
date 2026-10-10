import { define } from '@yaw-rx/ystate';
import { Subject, timer, mergeMap, throwError, of } from 'rxjs';

const loginErrors = ['auth server unreachable', 'invalid credentials', 'account locked', 'rate limited'];
const simulateLogin = () => timer(2000).pipe(
  mergeMap(() => Math.random() > 0.2
    ? of({ token: `tok_${Date.now()}` })
    : throwError(() => new Error(loginErrors[Math.floor(Math.random() * loginErrors.length)]))),
);

export const loginRequest = new Subject<void>();
export const logoutRequest = new Subject<void>();
export const retryRequest = new Subject<void>();

export const Auth = define({
  nodes: {
    loggedOut: { since: 0 },
    authenticated: { token: '', authenticatedAt: 0 },
    loginFailed: { reason: '' },
  },
  edges: {
    login: { from: 'loggedOut', to: 'authenticated', on: 'authenticate.next' },
    loginError: { from: 'loggedOut', to: 'loginFailed', on: 'authenticate.error' },
    retry: { from: 'loginFailed', to: 'loggedOut', on: 'retryLogin.next' },
    expire: { from: 'authenticated', to: 'loggedOut', on: 'sessionExpire.next' },
    logout: { from: 'authenticated', to: 'loggedOut', on: 'logoutSignal.next' },
  },
}).implement({
  authenticate: {
    $: () => loginRequest.pipe(mergeMap(() => simulateLogin())),
    next: result => ({ token: result.token, authenticatedAt: Date.now() }),
    error: err => ({ reason: String(err) }),
  },
  retryLogin: {
    $: () => retryRequest.pipe(mergeMap(() => timer(800))),
    next: () => ({ since: Date.now() }),
  },
  sessionExpire: {
    $: () => timer(120000),
    next: (_result, _dest, source) => ({ since: source.authenticatedAt }),
  },
  logoutSignal: {
    $: () => logoutRequest,
    next: () => ({ since: Date.now() }),
  },
});
