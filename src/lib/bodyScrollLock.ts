let activeLockCount = 0;

export function lockBodyScroll(): void {
  activeLockCount += 1;
  document.body.style.overflow = 'hidden';
}

export function unlockBodyScroll(): void {
  activeLockCount = Math.max(0, activeLockCount - 1);
  if (activeLockCount === 0) {
    document.body.style.overflow = '';
  }
}

export function forceUnlockBodyScroll(): void {
  activeLockCount = 0;
  document.body.style.overflow = '';
}
