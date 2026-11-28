// Localização do passageiro pelo GPS do navegador. Fica só no aparelho: nada vai para o servidor.
import { useCallback, useEffect, useState } from "react";
import { dist } from "./eta";
import { STOPS, type StopRef } from "./qr";

export type Pos = [number, number];
export type GeoState = { pos: Pos | null; error: string; loading: boolean };

const OPTS: PositionOptions = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 };

function erro(e: GeolocationPositionError) {
  if (e.code === e.PERMISSION_DENIED) return "Localização negada. Busque o ponto pelo nome.";
  if (e.code === e.TIMEOUT) return "O GPS demorou a responder. Tente de novo.";
  return "Não foi possível achar sua localização.";
}

// Pede a posição só quando o passageiro toca no botão (locate), nunca ao abrir a página.
// auto: lê sem perguntar se a permissão já foi dada antes.
export function usePosition(auto = false) {
  const [s, setS] = useState<GeoState>({ pos: null, error: "", loading: false });
  const locate = useCallback(() => {
    if (!("geolocation" in navigator)) return setS({ pos: null, error: "Este navegador não tem GPS.", loading: false });
    if (!window.isSecureContext) return setS({ pos: null, error: "A localização só funciona em HTTPS.", loading: false });
    setS((x) => ({ ...x, error: "", loading: true }));
    navigator.geolocation.getCurrentPosition(
      (p) => setS({ pos: [p.coords.latitude, p.coords.longitude], error: "", loading: false }),
      (e) => setS({ pos: null, error: erro(e), loading: false }),
      OPTS,
    );
  }, []);
  useEffect(() => {
    if (!auto || !navigator.permissions) return;
    navigator.permissions.query({ name: "geolocation" }).then((p) => { if (p.state === "granted") locate(); }).catch(() => {});
  }, [auto, locate]);
  return { ...s, locate };
}

export function nearestStops(pos: Pos, n = 3): (StopRef & { meters: number })[] {
  return STOPS.map((s) => ({ ...s, meters: dist(pos, [s.lat, s.lon]) })).sort((a, b) => a.meters - b.meters).slice(0, n);
}

export function metros(m: number) {
  return m < 1000 ? `~${Math.round(m / 10) * 10} m` : `~${(m / 1000).toFixed(1).replace(".", ",")} km`;
}
