import { iniciais } from "../conta";

// Foto da pessoa ou, sem foto, as iniciais do nome.
export function Avatar({ nome, foto, size = 26 }: { nome: string; foto?: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden="true">
      {foto ? <img src={foto} alt="" /> : iniciais(nome)}
    </span>
  );
}
