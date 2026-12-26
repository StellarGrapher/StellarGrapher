/**
 * Tracks on-page forms that hold typed input a navigation would throw away.
 * Forms mark themselves while they have unsaved input; controls that change
 * the page's context (such as the network selector) check before proceeding.
 */
const owners = new Set<string>();

export const DISCARD_INPUT_MESSAGE =
  "You have unsaved input on this page. Switching networks will discard it. Continue?";

export function setUnsavedInput(owner: string, dirty: boolean): void {
  if (dirty) owners.add(owner);
  else owners.delete(owner);
}

export function hasUnsavedInput(): boolean {
  return owners.size > 0;
}
