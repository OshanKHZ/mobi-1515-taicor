// Tema claro ou escuro, guardado no navegador e aplicado em <html data-theme>.
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

function stored(): Theme {
  try {
    return localStorage.getItem("theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

let theme: Theme = stored();
document.documentElement.dataset.theme = theme;
const subs = new Set<() => void>();

export function setTheme(next: Theme) {
  theme = next;
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch {
    /* sem armazenamento: o tema vale só nesta sessão */
  }
  subs.forEach((f) => f());
}

export function useTheme(): Theme {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => theme);
}
