import type { ObservedValueOf } from 'rxjs'
import type { EdgeDef, EdgeName, NodeData } from '../graph.js'
import type { EdgeEvent, EdgeEventUnion, RunningMachine } from '../machine.js'

/**
 * Whether an event is a firing of the edge named `name`. In a `filter` on a
 * running machine's `event$`, it keeps that edge's firings, typed as them.
 *
 * @param name - The edge's name.
 * @returns A predicate on events.
 */
export function isEdge<TName extends string>(
  name: TName,
): <TEvent extends { edge: string }>(event: TEvent) => event is Extract<TEvent, { edge: TName }>
/**
 * Whether an event is a firing of the edge named `name`, for a graph whose
 * node set and incidence relation are still type parameters:
 * `isEdge<TNodes, TEdges, TName>(name)`, the name checked against the
 * incidence relation. In a `filter` on the machine's `event$`, it keeps that
 * edge's firings, typed through the incidence relation.
 *
 * @param name - The edge's name.
 * @returns A predicate on events.
 */
export function isEdge<
  TNodes extends Record<string, NodeData>,
  TEdges extends Record<string, EdgeDef<TNodes>>,
  TName extends EdgeName<TEdges>,
>(name: TName): (event: EdgeEventUnion<'', TNodes, TEdges>) => event is EdgeEvent<'', TNodes, TEdges, TName>
export function isEdge(name: string) {
  return (event: ObservedValueOf<RunningMachine['event$']>) => event.edge === name
}
