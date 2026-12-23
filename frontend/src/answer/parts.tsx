import type { KeyboardEvent, ReactNode } from "react";

export const Note = ({ children }: { children: ReactNode }) => (
  <p className="m-0 rounded-md bg-surface-container p-3 body-md">{children}</p>
);

export const Muted = ({ children }: { children: ReactNode }) => (
  <p className="m-0 body-sm text-on-surface-variant">{children}</p>
);

export const Eyebrow = ({ children }: { children: ReactNode }) => (
  <h3 className="m-0 label-md text-on-surface-variant uppercase">{children}</h3>
);

// Escape closes the innermost panel only
export const onEscape = (close: () => void) => (e: KeyboardEvent) => {
  if (e.key !== "Escape") return;
  e.stopPropagation();
  close();
};
