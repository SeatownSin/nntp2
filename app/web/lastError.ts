/**
 * The error of whichever change ran last, so that an old error goes once
 * something newer works.
 */
export function lastError(
  changes: readonly { readonly submittedAt: number; readonly error: Error | null }[],
): Error | null {
  return changes.reduce((a, b) => (b.submittedAt > a.submittedAt ? b : a)).error;
}
