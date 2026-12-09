import { filter, map, type Observable } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { NodeState, StateUnion } from '../transitions.js'
import { isNode } from './isNode.js'
import { nodeOnEntry$ } from './nodeOnEntry.js'
import type { RunningNode } from './runningNode.js'

/**
 * The data of the node named `name`, once, when the machine enters it
 * next; nothing when it enters another node (`nodeOnEntry$`). For a machine
 * whose states are the `StateUnion` of its node map, including one whose
 * node map is still a type parameter, the data is typed through the node
 * map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, once, as the machine enters it.
 */
export function nodeDataOnEntry$<TNodes extends Record<string, NodeData>, TName extends NodeName<TNodes>>(
  state$: Observable<StateUnion<TNodes>>,
  name: TName,
): Observable<NodeState<TNodes, TName>['data']>
/**
 * The data of the node named `name`, once, when the machine enters it next,
 * for any other machine's states, such as a supergraph's: the data typed as
 * that node's in the states.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, once, as the machine enters it.
 */
export function nodeDataOnEntry$<TNode extends RunningNode, TName extends TNode['node']>(
  state$: Observable<TNode>,
  name: TName,
): Observable<Extract<TNode, { node: TName }>['data']>
export function nodeDataOnEntry$(state$: Observable<RunningNode>, name: string): Observable<NodeData> {
  return nodeOnEntry$(state$).pipe(
    filter(isNode(name)),
    map((node) => node.data),
  )
}
