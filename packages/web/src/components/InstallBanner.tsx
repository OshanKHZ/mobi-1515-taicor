// Convite discreto para instalar a Urca na tela inicial. Some se já instalado ou dispensado (7 dias).
import { usePwaInstall } from "../pwa";

export function InstallBanner() {
  const { show, canPrompt, isIos, install, dismiss } = usePwaInstall();
  if (!show) return null;
  return (
    <div className="install-banner" role="region" aria-label="Instalar a Urca">
      <img src="/pwa-192.png" alt="" width={36} height={36} />
      <p>
        <b>Urca no seu celular</b>
        <small>{canPrompt ? "Abra o ponto direto da tela inicial." : isIos ? "Toque em Compartilhar e depois em Adicionar à Tela de Início." : ""}</small>
      </p>
      {canPrompt ? <button className="install-ok" onClick={install}>Instalar</button> : null}
      <button className="install-x" onClick={dismiss} aria-label="Dispensar">×</button>
    </div>
  );
}
