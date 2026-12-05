import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

const openDialogs = new Set<HTMLElement>();
const inertLocks = new Map<HTMLElement, { count: number; original: boolean }>();
let previousBodyOverflow = '';

/** Isolate only siblings, preserving this dialog's inherited theme and nested dialogs. */
function isolateDialog(dialog: HTMLElement) {
  const siblings: HTMLElement[] = [];
  let branch: HTMLElement = dialog;
  while (branch.parentElement) {
    for (const sibling of branch.parentElement.children) {
      if (sibling instanceof HTMLElement && sibling !== branch) {
        const lock = inertLocks.get(sibling) || {
          count: 0,
          original: sibling.inert,
        };
        lock.count += 1;
        inertLocks.set(sibling, lock);
        siblings.push(sibling);
        sibling.inert = true;
      }
    }
    if (branch.parentElement === document.body) break;
    branch = branch.parentElement;
  }
  return () =>
    siblings.forEach((element) => {
      const lock = inertLocks.get(element);
      if (!lock || --lock.count > 0) return;
      element.inert = lock.original;
      inertLocks.delete(element);
    });
}

/** Modal isolation, keyboard containment, scroll locking, and focus restoration. */
export default function AccessibleDialog({
  children,
  onClose,
  label,
  className,
  style,
  dismissOnBackdrop = true,
}: {
  children: ReactNode;
  onClose: () => void;
  label: string;
  className?: string;
  style?: CSSProperties;
  dismissOnBackdrop?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current;
    if (!dialog) return;
    const restoreSiblings = isolateDialog(dialog);
    if (!openDialogs.size) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogs.add(dialog);
    const isActive = () => {
      const available = [...openDialogs].filter(
        (item) => !item.closest('[inert]')
      );
      return (
        available
          .reverse()
          .find(
            (item) =>
              !available.some((other) => item !== other && item.contains(other))
          ) === dialog
      );
    };
    const controls = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (element) =>
          element.getClientRects().length > 0 &&
          !element.closest('[inert], [hidden], [aria-hidden="true"]')
      );
    const focusFirst = () =>
      (controls()[0] || dialog).focus({ preventScroll: true });
    if (isActive()) focusFirst();
    const containFocus = (event: FocusEvent) => {
      if (
        isActive() &&
        event.target instanceof Node &&
        !dialog.contains(event.target)
      )
        focusFirst();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (!isActive()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
      }
      if (event.key !== 'Tab') return;
      const items = controls();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last || dialog : first || dialog).focus({
          preventScroll: true,
        });
      } else if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === dialog)
      ) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (
        !event.shiftKey &&
        (document.activeElement === last || document.activeElement === dialog)
      ) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    // Framework form transitions can remove the focused field and leave focus
    // on body. Escape must still dismiss the active (not an underlying) modal.
    document.addEventListener('keydown', handleKey);
    document.addEventListener('focusin', containFocus);
    const observer = new MutationObserver(() => {
      if (
        isActive() &&
        (!dialog.contains(document.activeElement) ||
          (document.activeElement instanceof HTMLButtonElement &&
            document.activeElement.disabled))
      )
        focusFirst();
    });
    observer.observe(dialog, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'hidden'],
    });
    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('focusin', containFocus);
      restoreSiblings();
      openDialogs.delete(dialog);
      if (!openDialogs.size)
        document.body.style.overflow = previousBodyOverflow;
      if (previous?.isConnected && !previous.closest('[inert]'))
        previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      style={style}
      onClick={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget)
          onClose();
      }}
      className={
        className ||
        'fixed inset-0 z-50 overflow-y-auto bg-[var(--theme-overlay)] px-4 py-6 backdrop-blur-md sm:py-10'
      }
    >
      {children}
    </div>
  );
}
