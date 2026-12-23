/**
 * Runs fn, and once more after a short pause if it fails. Covers the burst of requests
 * right after sign-up, when a first call can fail and the second succeeds.
 */
export async function retryOnce<T>(fn: () => Promise<T>, delayMs = 1500): Promise<T> {
  try {
    return await fn();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return fn();
  }
}
