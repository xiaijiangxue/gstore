let backHandler: (() => void) | null = null;

export function setBackHandler(handler: (() => void) | null) {
  backHandler = handler;
}

export function goBack() {
  backHandler?.();
}

export function hasBackHandler(): boolean {
  return backHandler !== null;
}
