// Estado da sessão: em que etapa cada caso está. 1 = só o Vigia detectou,
// 3 = Investigador e Revisor já concluíram e o caso espera a decisão humana.
import type { Alert } from "./api/types";

const investigated = new Set<string>();
export const markInvestigated = (id: string) => void investigated.add(id);
export const investigatedCount = () => investigated.size;

export const STEPS = ["Vigia", "Investigador", "Revisor", "Você"] as const;

export function stepsDone(a: Alert): number {
  if (a.status !== "pending") return 4;
  return investigated.has(a.id) ? 3 : 1;
}

export function statusOf(a: Alert): { label: string; tone: "amber" | "blue" | "green" | "red" } {
  if (a.status === "approved") return { label: "Publicado", tone: "green" };
  if (a.status === "rejected") return { label: "Rejeitado", tone: "red" };
  return investigated.has(a.id) ? { label: "Esperando você", tone: "blue" } : { label: "Pendente", tone: "amber" };
}
