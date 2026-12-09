import { filter, map, type Observable } from 'rxjs'
import type { NodeData, NodeName } from '../graph.js'
import type { NodeState, StateUnion } from '../transitions.js'
import { isNode } from './isNode.js'
import { nodeOnExit$ } from './nodeOnExit.js'
import type { RunningNode } from './runningNode.js'

/**
 * The data of the node named `name`, each time the machine leaves it
 * (`nodeOnExit$`). For a machine whose states are the `StateUnion` of its
 * node map, including one whose node map is still a type parameter, the
 * data is typed through the node map.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, each time the machine leaves it.
 */
export function nodeDataOnExit$<TNodes extends Record<string, NodeData>, TName extends NodeName<TNodes>>(
  state$: Observable<StateUnion<TNodes>>,
  name: TName,
): Observable<NodeState<TNodes, TName>['data']>
/**
 * The data of the node named `name`, each time the machine leaves it, for
 * any other machine's states, such as a supergraph's: the data typed as that
 * node's in the states.
 *
 * @param state$ - The machine's `state$`.
 * @param name - The node's name.
 * @returns The node's data, each time the machine leaves it.
 */
export function nodeDataOnExit$<TNode extends RunningNode, TName extends TNode['node']>(
  state$: Observable<TNode>,
  name: TName,
): Observable<Extract<TNode, { node: TName }>['data']>
export function nodeDataOnExit$(state$: Observable<RunningNode>, name: string): Observable<NodeData> {
  return nodeOnExit$(state$).pipe(
    filter(isNode(name)),
    map((node) => node.data),
  )
}
