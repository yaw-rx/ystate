/**
 * Whether an event is a firing of the edge named `name`. In a `filter` on a
 * running machine's `event$`, it keeps that edge's firings, typed as them.
 *
 * @param name - The edge's name.
 * @returns A predicate on events.
 */
export const isEdge =
  <TName extends string>(name: TName) =>
  <TEvent extends { edge: string }>(event: TEvent): event is Extract<TEvent, { edge: TName }> =>
    event.edge === name
