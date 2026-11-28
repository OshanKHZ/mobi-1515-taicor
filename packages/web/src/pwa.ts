// Instalação como app (PWA). Android/Chrome: prompt nativo (beforeinstallprompt).
// iOS/Safari não tem prompt: mostramos o caminho Compartilhar → Adicionar à Tela de Início.
import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const KEY = "urca.pwa.dismissed";
const TTL = 7 * 24 * 3600 * 1000;

// Captura cedo: o evento pode disparar antes do banner montar.
let deferred: InstallEvent | null = null;
const subs = new Set<() => void>();
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as InstallEvent; subs.forEach((f) => f()); });
window.addEventListener("appinstalled", () => { deferred = null; subs.forEach((f) => f()); });

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function dismissedRecently() {
  try { return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < TTL; } catch { return false; }
}

export function usePwaInstall() {
  const [, tick] = useState(0);
  const [hidden, setHidden] = useState(dismissedRecently);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const installed = standalone();
  return {
    canPrompt: !!deferred,
    isIos: ios(),
    show: !installed && !hidden && (!!deferred || ios()),
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      tick((n) => n + 1);
    },
    dismiss: () => {
      try { localStorage.setItem(KEY, String(Date.now())); } catch { /* sem armazenamento: some só nesta visita */ }
      setHidden(true);
    },
  };
}
