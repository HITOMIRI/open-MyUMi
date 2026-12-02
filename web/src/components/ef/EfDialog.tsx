import { useEffect, useRef, type ReactNode } from 'react';

type Variant = 'dialog' | 'drawer';

/**
 * Native <dialog> so focus is trapped, Esc closes, and the backdrop blocks the
 * page. jsdom does not implement showModal/close, so both fall back to the
 * `open` attribute — that also keeps component tests runnable.
 */
export function EfDialog({
  open,
  onClose,
  labelledBy,
  variant = 'dialog',
  className,
  children,
}: {
  open: boolean;
  onClose(): void;
  labelledBy?: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open) {
      dialog.classList.remove('is-closing');
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      }
      return;
    }

    if (!dialog.open) return;
    dialog.classList.add('is-closing');
    const timer = window.setTimeout(() => {
      dialog.classList.remove('is-closing');
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }, 200);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    const onClick = (event: MouseEvent) => {
      if (event.target === dialog) onClose();
    };
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('click', onClick);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('click', onClick);
    };
  }, [onClose]);

  const base = variant === 'drawer' ? 'ef-drawer' : 'ef-dialog';

  return (
    <dialog ref={ref} className={`${base}${className ? ` ${className}` : ''}`} aria-labelledby={labelledBy}>
      {variant === 'drawer' ? <div className="body">{children}</div> : children}
    </dialog>
  );
}
