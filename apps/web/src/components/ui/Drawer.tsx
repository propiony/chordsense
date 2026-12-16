import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Unique id for the title, which names the dialog. */
  titleId: string;
  testId?: string;
  /** Called when the drawer opens, e.g. to focus a search box. Defaults to the close button. */
  onOpened?: () => void;
  /** Fixed content under the title (search box, tabs). */
  header?: ReactNode;
  /** The rest of the panel: usually a scrolling body and a footer. */
  children: ReactNode;
}

/**
 * A panel that slides in from the right over a dimmed page. Esc, the × or a click
 * outside closes it; focus stays inside while it is open and goes back afterwards.
 */
export default function Drawer({ open, onClose, title, titleId, testId, onOpened, header, children }: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onOpenedRef = useRef(onOpened);

  useEffect(() => {
    onOpenedRef.current = onOpened;
  });

  // Focus inside when it opens; stop the page behind from scrolling.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (onOpenedRef.current) onOpenedRef.current();
    else closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    // Keep Tab inside the drawer while it is open.
    if (event.key === "Tab" && panelRef.current) {
      const focusable = panelRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, a[href]");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`} inert={!open} onKeyDown={onKeyDown}>
      <div
        className={`absolute inset-0 bg-ink/30 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        className={`absolute top-0 right-0 bottom-0 flex w-full max-w-[440px] flex-col border-l border-line bg-card transition-[translate,box-shadow] duration-200 ease-out ${
          open ? "translate-x-0 shadow-2xl" : "translate-x-full shadow-none"
        }`}
      >
        <div className="shrink-0 border-b border-line px-5 pt-5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <h3 id={titleId} className="ui-heading text-2xl text-ink">
              {title}
            </h3>
            <button
              ref={closeRef}
              onClick={onClose}
              aria-label={`Close ${title.toLowerCase()}`}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-edge text-ink-soft transition hover:border-accent hover:text-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {header}
        </div>

        {children}
      </div>
    </div>
  );
}
