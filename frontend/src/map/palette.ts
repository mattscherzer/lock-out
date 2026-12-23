export const PALETTE_KEY = "lockout:palette";
const listeners = new Set<() => void>();

// the legend bar and the phone menu both subscribe here
export const subscribePalette = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export const palette = () => document.documentElement.dataset.palette === "cb";

export function setPalette(on: boolean) {
  const { dataset } = document.documentElement;
  if (on) dataset.palette = "cb";
  else delete dataset.palette;
  listeners.forEach((fn) => fn());
  try {
    if (on) localStorage.setItem(PALETTE_KEY, "cb");
    else localStorage.removeItem(PALETTE_KEY);
  } catch {
    // blocked storage: the palette still applies this visit
  }
}
