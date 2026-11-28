import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "./Icon";

// Leitor de QR com a câmera do celular. Usa o BarcodeDetector do navegador
// quando existe (Android/Chrome) e o jsQR nos demais (iPhone/Safari).
// Devolve o código do ponto lido de um QR da Urca (/ponto/<id>) ou o texto cru.

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

export function pontoDoQR(texto: string): { stopId: string; qr?: string } | null {
  try {
    const u = new URL(texto);
    const m = u.pathname.match(/\/ponto\/([^/?#]+)/);
    if (m) return { stopId: decodeURIComponent(m[1]), qr: u.searchParams.get("qr") ?? undefined };
  } catch { /* não é URL */ }
  return /^[A-Za-z0-9]{3,16}$/.test(texto.trim()) ? { stopId: texto.trim() } : null;
}

export function LeitorQR({ onLer, onFechar }: { onLer: (texto: string) => void; onFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null, raf = 0, vivo = true;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const det = BD ? new BD({ formats: ["qr_code"] }) : null;
    const loop = async () => {
      if (!vivo) return;
      const v = video.current;
      if (v && v.readyState >= 2 && v.videoWidth) {
        try {
          let texto: string | null = null;
          if (det) texto = (await det.detect(v))[0]?.rawValue ?? null;
          else if (ctx) {
            canvas.width = v.videoWidth; canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0);
            texto = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? null;
          }
          if (texto) { vivo = false; onLer(texto); return; }
        } catch { /* quadro ruim: tenta o próximo */ }
      }
      raf = requestAnimationFrame(loop);
    };
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => { stream = s; if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); } raf = requestAnimationFrame(loop); })
      .catch(() => setErro("Não foi possível abrir a câmera. Permita o acesso à câmera ou digite o ponto."));
    return () => { vivo = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onLer]);
  return (
    <div className="qrl" role="dialog" aria-modal="true" aria-label="Ler QR do ponto">
      <div className="qrl-box">
        <button className="chat-close" onClick={onFechar} aria-label="Fechar">×</button>
        <b>Aponte para o QR do ponto</b>
        <div className="qrl-video">
          <video ref={video} playsInline muted />
          <span className="qrl-mira" />
        </div>
        {erro ? <p className="qrl-erro"><Icon name="warn" size={12} />{erro}</p> : <small>O QR fica colado no abrigo do ponto.</small>}
      </div>
    </div>
  );
}

// Leitor que abre a página do ponto lido, mantendo o ?qr= para contar o acesso (Landing e /ponto).
export function LeitorPonto({ onFechar }: { onFechar: () => void }) {
  const navigate = useNavigate();
  const fechar = useRef(onFechar);
  useEffect(() => { fechar.current = onFechar; });
  const lido = useCallback((texto: string) => {
    const p = pontoDoQR(texto);
    if (!p) return fechar.current();
    navigate(`/ponto/${encodeURIComponent(p.stopId)}${p.qr ? `?qr=${encodeURIComponent(p.qr)}` : ""}`);
  }, [navigate]);
  return <LeitorQR onLer={lido} onFechar={onFechar} />;
}
