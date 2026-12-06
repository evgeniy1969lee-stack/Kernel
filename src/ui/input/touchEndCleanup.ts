/** Reserve cleanup until after all native listeners have processed the release. */
export function deferTouchEndCleanup<T extends object>(
  pending: T,
  current: () => T | null,
  cancel: () => void,
): () => void {
  let active = true;
  const timer = setTimeout(() => {
    if (!active) return;
    active = false;
    if (current() === pending) cancel();
  }, 0);

  return () => {
    active = false;
    clearTimeout(timer);
  };
}
