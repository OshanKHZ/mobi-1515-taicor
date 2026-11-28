// Tipo de veículo de cada linha, pelo route_type do GTFS da SMTR (gerado em src/data/modos.json).
// 700 ônibus, 702 BRT (ônibus expresso), 200 executivo; 0 e 900 são VLT (bonde),
// que vem do GTFS da concessionária do VLT quando a API fornecer.
import modos from "./data/modos.json";

export type Modo = "onibus" | "brt" | "vlt";

export function modoDe(line: string, routeType?: number): Modo {
  const t = routeType ?? (modos as Record<string, number>)[line];
  if (t === 702) return "brt";
  if (t === 0 || t === 900) return "vlt";
  return "onibus";
}

export const MODO_LABEL: Record<Modo, string> = { onibus: "Ônibus", brt: "BRT", vlt: "VLT" };
