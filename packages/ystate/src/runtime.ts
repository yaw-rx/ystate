import { BehaviorSubject, Observable, ReplaySubject, Subject, filter, type Subscription } from 'rxjs';
import type { NodeData, EdgeDef, TransitionDef, HandlerDirection, NamespaceKind, NodeName, DepKey } from './graph.js';
import { ROOT } from './graph.js';
import type { MachineStatus, MachineSet, RunningMachine, AnyIncidenceMachine, InitialNodeData, SupergraphStateUnion, NamespaceStateUnion, DepStateUnion, UnionedDepKeys, SupergraphEventUnion, NamespaceEventUnion, DepEventUnion } from './machine.js';

// --- Runtime errors ---

/**
 * The environment Observable returned by a transition's '$' factory
 * errored and no 'error' handler or error edge exists. The machine
 * cannot recover.
 */
export class MachineUnhandledError extends Error {
  node: string
  transition: string
  namespace: string
  cause: unknown
  constructor(node: string, transition: string, namespace: string, cause: unknown) {
    super(`Transition '${transition}' environment Observable errored at node '${node}'${namespace ? ` (namespace '${namespace}')` : ''}: no error handler or error edge`)
    this.node = node
    this.transition = transition
    this.namespace = namespace
    this.cause = cause
  }
}

/**
 * The environment Observable returned by a transition's '$' factory
 * completed without emission and no 'complete' handler or complete
 * edge exists. The machine is stuck on a non-terminal node with no
 * way to progress.
 */
export class MachineCompletionError extends Error {
  node: string
  transition: string
  namespace: string
  constructor(node: string, transition: string, namespace: string) {
    super(`Transition '${transition}' environment Observable completed without emission at node '${node}'${namespace ? ` (namespace '${namespace}')` : ''}: no complete handler or complete edge`)
    this.node = node
    this.transition = transition
    this.namespace = namespace
  }
}

/**
 * One namespace of a `RunningMachineSet`: its streams, with `state$`
 * emitting `TState` and `event$` emitting `TEvent`, and whether it is
 * unioned or disjoint.
 *
 * @template TState - The states the namespace emits.
 * @template TKind - `'unioned'` or `'disjoint'`.
 * @template TEvent - The edge firings the namespace emits.
 */
export interface RunningNamespace<
  TState,
  TKind extends NamespaceKind = NamespaceKind,
  TEvent = { edge: string; from: string; to: string }
> {
  status$: Observable<MachineStatus>
  state$: Observable<TState>
  event$: Observable<TEvent>
  kind: TKind
}

/**
 * The namespaces of a `RunningMachineSet`:
 *
 * - `ROOT`: every state of V' [`SupergraphStateUnion`].
 * - a unioned dep k: the states under `k.` [`NamespaceStateUnion`].
 * - a disjoint dep k: the states of its own running instance [`DepStateUnion`].
 *
 * @template TNodes - V, the root node set.
 * @template TEdges - E, the root incidence relation.
 * @template TDeps - The root's deps [{ IMₖ }ₖ∈K].
 */
export type RunningNamespaces<
  TNodes extends Record<string, NodeData>,
  TEdges extends Record<string, EdgeDef<TNodes>>,
  TDeps
> = { [ROOT]: RunningNamespace<SupergraphStateUnion<TNodes, TEdges, TDeps>, 'unioned', SupergraphEventUnion<TNodes, TEdges, TDeps>> } & (string extends keyof TDeps
  ? {}
  : {
      [K in DepKey<TDeps>]: K extends UnionedDepKeys<TEdges>
        ? RunningNamespace<NamespaceStateUnion<K, TDeps[K]>, 'unioned', NamespaceEventUnion<K, TDeps[K]>>
        : RunningNamespace<DepStateUnion<TDeps[K]>, 'disjoint', DepEventUnion<TDeps[K]>>
    })

/**
 * A running collection of machines. Provides uniform `RunningMachine`
 * access for every namespace in the `MachineSet`:
 *
 * - `ROOT`: the supergraph's full `state$`/`event$` streams,
 *   kind `'unioned'`.
 * - Unioned namespaces: filtered views of the root streams by prefix
 *   [each fₖ(Gₖ) contributes a namespace prefix to V'], kind `'unioned'`.
 * - Disjoint namespaces: independent running instances passed in
 *   [Vₖ ∩ V' = ∅], kind `'disjoint'`.
 *
 * `state$` emits the states of the root supergraph V'
 * [`SupergraphStateUnion`].
 *
 * @template TNodes - V = { vᵢ }, the node set of the root IncidenceMachine.
 * @template TEdges - The incidence relation [E = { eᵢ }].
 * @template TTransitions - The transition implementations [δ = { δⱼ }].
 * @template TDeps - The K-indexed family of dep IncidenceMachines [{ IMₖ }ₖ∈K].
 */
export interface RunningMachineSet<
  TNodes extends Record<string, NodeData> = Record<string, NodeData>,
  TEdges extends Record<string, EdgeDef<TNodes>> = Record<string, EdgeDef<TNodes>>,
  TTransitions extends Record<string, TransitionDef> = Record<string, TransitionDef>,
  TDeps extends Record<string, AnyIncidenceMachine> = Record<string, AnyIncidenceMachine>
> extends Omit<RunningMachine, 'state$' | 'event$'> {
  state$: Observable<SupergraphStateUnion<TNodes, TEdges, TDeps>>
  event$: Observable<SupergraphEventUnion<TNodes, TEdges, TDeps>>
  runningMachines: RunningNamespaces<TNodes, TEdges, TDeps>
  source: MachineSet<TNodes, TEdges, TTransitions, TDeps>
  /**
   * Ends the machine set from outside the graph: tears down every
   * active transition subscription [the `$` observables of Out(q(n))],
   * completes `state$`/`event$` (including the unioned namespace views,
   * which are filtered projections of the same streams), and reports
   * status 'stopped'.
   *
   * This is the external counterpart to terminal-node completion
   * [v ∈ F, outdeg(v) = 0]: a machine whose graph has no terminal node
   * [F = ∅] can never end itself, so the owner that called `start()` is
   * the only party able to end it. Idempotent - stopping a machine that
   * is already 'complete', 'error', or 'stopped' is a no-op.
   *
   * Disjoint running machines passed into `start()` are NOT stopped:
   * they were started by their own owner, and ownership of a machine's
   * lifetime never transfers [Vₖ ∩ V' = ∅ - they run independently].
   */
  stop(): void
}

/**
 * Starts a machine set, traversing the root supergraph G' = (V', E').
 *
 * On entry to a node v ∈ V', the runtime subscribes to the `$` observables
 * of all transitions whose edges leave v [Out(v) ⊆ E']. When an observable
 * emits, the corresponding transition function δⱼ (`next` or `error`)
 * runs, producing q(n+1). Previous subscriptions are torn down before
 * entering the new node.
 *
 * Transition resolution uses the correspondence lookup, indexed by namespace
 * then by local transition name [correspondence.transitions[ns][j] → δⱼ],
 * so no runtime tree-walking of the composition tree is required.
 *
 * @param machineSet - A `MachineSet` produced by `closeMachineSet()`.
 * @param entry - The starting node [v₀ ∈ V, the root machine's node set].
 * @param runningMachines - Running instances of disjoint machines [Vₖ ∩ V' = ∅].
 * @param initialNodeData - Partial map of nodes to partial data, amending any node in V'.
 * @returns A `RunningMachineSet`.
 */
export function startMachineSet<
  TNodes extends Record<string, NodeData>,
  TEdges extends Record<string, EdgeDef<TNodes>>,
  TTransitions extends Record<string, TransitionDef>,
  TDeps extends Record<string, AnyIncidenceMachine> = Record<string, AnyIncidenceMachine>
>(
machineSet: MachineSet<TNodes, TEdges, TTransitions, TDeps>,
  entry: NodeName<TNodes>,
  runningMachines?: Record<string, RunningMachine>,
  initialNodeData?: InitialNodeData<TNodes, TEdges, TDeps>,
): RunningMachineSet<TNodes, TEdges, TTransitions, TDeps> {
  const rootGraph = machineSet.graphs[ROOT].graph
  const { correspondence } = machineSet
  const edgeSubject = new Subject<{ edge: string; from: string; to: string }>()

  const edgeNamespace: Record<string, string> = {}
  for (const [ns, maps] of Object.entries(correspondence.preimage)) {
    for (const globalEdge of Object.keys(maps.edges)) {
      edgeNamespace[globalEdge] = ns
    }
  }
  const nodeNamespace: Record<string, string> = {}
  for (const [ns, maps] of Object.entries(correspondence.preimage)) {
    for (const globalNode of Object.keys(maps.nodes)) {
      nodeNamespace[globalNode] = ns
    }
  }

  const initialDataByName: Record<string, Partial<NodeData> | undefined> = initialNodeData ?? {}
  const nodes: Record<string, NodeData> = {}
  for (const [name, data] of Object.entries(rootGraph.nodes)) {
    nodes[name] = { ...data, ...initialDataByName[name] }
  }

  const status$ = new BehaviorSubject<MachineStatus>('running')
  let current: { node: string; data: NodeData } = {
    node: entry,
    data: nodes[entry],
  }
  let subs: Subscription[] = []
  // Bumped on every teardown. A synchronous `$` (e.g. `of(x)`, `EMPTY`) emits
  // re-entrantly during `.subscribe()` - before its own subscription is even
  // registered - so a same-tick emit-then-complete would otherwise fire the
  // transition and then hit the completion guard at the *new* node. Each
  // listen batch captures the epoch; once a transition bumps it, every further
  // emission from the just-left node's subscriptions is ignored.
  let epoch = 0

  function teardown() {
    for (const s of subs) s.unsubscribe()
    subs = []
    epoch++
  }

  function parseEdgeOn(edgeDef: EdgeDef): { name: string; handler: HandlerDirection } {
    const [name, handler] = edgeDef.on.split('.') as [string, HandlerDirection]
    return { name, handler }
  }

  const stateSubject = new ReplaySubject<{ node: string; data: NodeData }>(1)

  function enter(namespacedNode: string, data: NodeData) {
    current = { node: namespacedNode, data }
    nodes[namespacedNode] = data

    const outgoing = Object.entries(rootGraph.edges).filter(([_, e]) => e.from === namespacedNode)
    if (outgoing.length === 0) {
      stateSubject.next(current)
      status$.next('complete')
      edgeSubject.complete()
      stateSubject.complete()
      return
    }
    listen(outgoing)
    stateSubject.next(current)
  }

  function listen(
    outgoing: [string, EdgeDef][],
  ) {
    const grouped = new Map<string, { transitionName: string; namespace: string; edges: [string, EdgeDef, HandlerDirection][] }>()

    for (const [edgeName, edge] of outgoing) {
      const { name: transitionName, handler } = parseEdgeOn(edge)
      const ns = edgeNamespace[edgeName] ?? ROOT
      const groupKey = `${ns}:${transitionName}`

      if (!grouped.has(groupKey)) {
        grouped.set(groupKey, { transitionName, namespace: ns, edges: [] })
      }
      grouped.get(groupKey)!.edges.push([edgeName, edge, handler])
    }

    // All subscriptions in this batch belong to the node being entered; if a
    // synchronous emission transitions us away mid-loop, the epoch changes and
    // we stop wiring the rest / ignore late emissions.
    const myEpoch = epoch
    const stale = (): boolean => epoch !== myEpoch

    for (const { transitionName, namespace: ns, edges } of grouped.values()) {
      if (stale()) break
      const tr = correspondence.transitions[ns]?.[transitionName]
      if (!tr) continue

      const sub = (tr.$(runningMachines ?? {}) as Observable<unknown>).subscribe({
        next: (value: unknown) => {
          if (stale()) return
          const match = edges.find(([_, __, h]) => h === 'next')
          if (!match) return
          const [edgeName, edge] = match
          const to = edge.to as string
          teardown()
          const targetData = nodes[to]
          const newData = tr.next(value, targetData, current.data, edgeName) as NodeData
          edgeSubject.next({ edge: edgeName, from: edge.from, to })
          enter(to, newData)
        },
        error: (err: unknown) => {
          if (stale()) return
          const match = edges.find(([_, __, h]) => h === 'error')
          if (!match || !tr.error) {
            const wrapped = new MachineUnhandledError(current.node, transitionName, ns, err)
            status$.next('error')
            teardown()
            edgeSubject.error(wrapped)
            stateSubject.error(wrapped)
            return
          }
          const [edgeName, edge] = match
          const to = edge.to as string
          teardown()
          const targetData = nodes[to]
          const newData = tr.error(err, targetData, current.data, edgeName) as NodeData
          edgeSubject.next({ edge: edgeName, from: edge.from, to })
          enter(to, newData)
        },
        complete: () => {
          if (stale()) return
          const match = edges.find(([_, __, h]) => h === 'complete')
          if (!match || !tr.complete) {
            const wrapped = new MachineCompletionError(current.node, transitionName, ns)
            status$.next('error')
            teardown()
            edgeSubject.error(wrapped)
            stateSubject.error(wrapped)
            return
          }
          const [edgeName, edge] = match
          const to = edge.to as string
          teardown()
          const targetData = nodes[to]
          const newData = tr.complete(undefined, targetData, current.data, edgeName) as NodeData
          edgeSubject.next({ edge: edgeName, from: edge.from, to })
          enter(to, newData)
        },
      })
      // If this sub emitted synchronously and already transitioned us on, the
      // epoch has moved - don't register it against the new node's batch.
      if (stale()) sub.unsubscribe()
      else subs.push(sub)
    }
  }

  const outgoing = Object.entries(rootGraph.edges).filter(([_, e]) => e.from === entry)
  if (outgoing.length === 0) {
    stateSubject.next(current)
    status$.next('complete')
    edgeSubject.complete()
    stateSubject.complete()
  } else {
    listen(outgoing)
    stateSubject.next(current)
  }

  const rootState$ = stateSubject.asObservable()
  const rootEvent$ = edgeSubject.asObservable()

  // The external counterpart to terminal-node entry [v ∈ F]: same
  // teardown, same stream completion, just triggered by the owner
  // instead of the graph. Guarded on 'running' so ending an
  // already-ended machine (terminal, errored, or stopped twice)
  // changes nothing - in particular it never regresses a 'complete'
  // status to 'stopped'.
  function stop(): void {
    if (status$.value !== 'running') return
    teardown()
    status$.next('stopped')
    edgeSubject.complete()
    stateSubject.complete()
  }

  function withStatus$<T extends object>(obj: T): T & { status$: Observable<MachineStatus> } {
    return Object.assign(obj, { status$: status$.asObservable() })
  }

  const result: Record<string, RunningMachine & { kind: NamespaceKind }> = {
    [ROOT]: withStatus$({ state$: rootState$, event$: rootEvent$, kind: 'unioned' as const }),
  }

  for (const ns of correspondence.unioned) {
    const prefix = `${ns}.`
    result[ns] = withStatus$({
      state$: rootState$.pipe(filter(s => s.node.startsWith(prefix) || s.node === ns)),
      event$: rootEvent$.pipe(filter(e => e.edge.startsWith(prefix))),
      kind: 'unioned' as const,
    })
  }

  if (runningMachines) {
    for (const [key, rm] of Object.entries(runningMachines)) {
      result[key] = { ...rm, kind: 'disjoint' }
    }
  }

  // `rootState$` emits only nodes of the closed root supergraph G' with
  // their data [V' = V ∪ ⋃ fₖ(Vₖ), the `SupergraphStateUnion`]; each
  // unioned view emits the `k.` slice of it, and each disjoint entry is
  // the running instance of that dep passed in.
  return withStatus$({ state$: rootState$, event$: rootEvent$, runningMachines: result, source: machineSet, stop }) as unknown as RunningMachineSet<TNodes, TEdges, TTransitions, TDeps>
}