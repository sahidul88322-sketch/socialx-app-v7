import { type TouchEvent, useRef } from 'react';
import type { AppTab } from '../types/socialx';

interface UseHorizontalSwipeTabsOptions {
  tabs: readonly AppTab[];
  activeTab: AppTab;
  enabled: boolean;
  onChangeTab: (tab: AppTab) => void;
}

const INTERACTIVE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="slider"], [data-no-tab-swipe="true"], audio, video, iframe';

function hasHorizontalScrollAncestor(target: EventTarget | null, stopAt: EventTarget | null): boolean {
  let node = target instanceof HTMLElement ? target : null;
  const boundary = stopAt instanceof HTMLElement ? stopAt : null;

  while (node && node !== boundary) {
    if (node.matches(INTERACTIVE_SELECTOR)) {
      return true;
    }
    const style = window.getComputedStyle(node);
    const overflowX = style.overflowX;
    if (
      (overflowX === 'auto' || overflowX === 'scroll' || overflowX === 'overlay') &&
      node.scrollWidth > node.clientWidth + 4
    ) {
      return true;
    }
    node = node.parentElement;
  }

  return false;
}

export function useHorizontalSwipeTabs({
  tabs,
  activeTab,
  enabled,
  onChangeTab,
}: UseHorizontalSwipeTabsOptions) {
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startScrollYRef = useRef(0);
  const startTimeRef = useRef(0);
  const lockRef = useRef<'none' | 'horizontal' | 'vertical' | 'ignored'>('none');
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);

  function reset() {
    lockRef.current = 'none';
  }

  function handleTouchStart(e: TouchEvent<HTMLElement>) {
    if (!enabled || e.touches.length !== 1) {
      lockRef.current = 'ignored';
      return;
    }
    if (hasHorizontalScrollAncestor(e.target, e.currentTarget)) {
      lockRef.current = 'ignored';
      return;
    }

    const touch = e.touches[0];
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    lastXRef.current = touch.clientX;
    lastYRef.current = touch.clientY;
    startScrollYRef.current = window.scrollY;
    startTimeRef.current = Date.now();
    lockRef.current = 'none';
  }

  function handleTouchMove(e: TouchEvent<HTMLElement>) {
    if (lockRef.current === 'ignored' || lockRef.current === 'vertical') return;
    if (e.touches.length !== 1) {
      lockRef.current = 'ignored';
      return;
    }

    // If the browser has begun native vertical scrolling, always yield to it.
    if (Math.abs(window.scrollY - startScrollYRef.current) > 6) {
      lockRef.current = 'vertical';
      return;
    }

    const touch = e.touches[0];
    lastXRef.current = touch.clientX;
    lastYRef.current = touch.clientY;

    const dx = touch.clientX - startXRef.current;
    const dy = touch.clientY - startYRef.current;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (lockRef.current === 'none') {
      if (absX < 10 && absY < 10) return;
      // Eagerly lock to vertical scroll whenever vertical intent is present.
      if (absY >= 12 || absY * 1.1 >= absX) {
        lockRef.current = 'vertical';
        return;
      }
      if (absX >= 18 && absX > absY * 1.8) {
        lockRef.current = 'horizontal';
      }
    }
  }

  function handleTouchEnd() {
    const lock = lockRef.current;
    const scrollDelta = Math.abs(window.scrollY - startScrollYRef.current);
    reset();
    if (!enabled || lock !== 'horizontal' || scrollDelta > 8) return;

    const dx = lastXRef.current - startXRef.current;
    const dy = lastYRef.current - startYRef.current;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    const elapsed = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = absX / elapsed;

    // Require clear horizontal intent and disallow slow drags or diagonal scrolls
    if (elapsed > 600) return;
    if (absY > 40 || absX <= absY * 1.8) return;
    const isDistanceSwipe = absX >= 72;
    const isFastFlick = absX >= 48 && velocity >= 0.5;
    if (!isDistanceSwipe && !isFastFlick) return;

    const currentIndex = tabs.indexOf(activeTab);
    if (currentIndex === -1) return;

    // Swipe left (dx < 0) => next tab; swipe right (dx > 0) => previous tab
    const nextIndex = dx < 0 ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= tabs.length) return;

    onChangeTab(tabs[nextIndex]);
  }

  return {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
    onTouchCancel: reset,
  };
}
