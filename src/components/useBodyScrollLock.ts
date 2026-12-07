import { useEffect } from 'react';

let activeScrollLocks = 0;
let savedBodyOverflow = '';

/**
 * Reference-counted body scroll lock for modals.
 * Prevents overlapping modals (e.g. WeeklyReportModal + UrgentAlertModal)
 * from leaving `document.body.style.overflow` stuck at `'hidden'` when
 * multiple modals close in the same render cycle.
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked) return;

    if (activeScrollLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeScrollLocks += 1;

    return () => {
      activeScrollLocks = Math.max(0, activeScrollLocks - 1);
      if (activeScrollLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [isLocked]);
}
