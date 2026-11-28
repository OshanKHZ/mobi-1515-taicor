export const minutes = (s: number) => `${Math.floor(s / 60)}min${String(s % 60).padStart(2, "0")}s`;
// Horário local de um ISO do engine ("2026-11-21T11:16:31-03:00" → "11:16" ou "11:16:31").
export const clock = (iso: string, seconds = false) => iso.slice(11, seconds ? 19 : 16);
