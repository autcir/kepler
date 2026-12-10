let appVisible = true;

export function setAppVisible(visible: boolean): void {
  appVisible = Boolean(visible);
}

export function isAppVisible(): boolean {
  return appVisible;
}
