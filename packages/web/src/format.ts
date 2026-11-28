export const minutes = (s: number) => `${Math.floor(s / 60)}min${String(s % 60).padStart(2, "0")}s`;
