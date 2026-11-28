import { useRef, useState } from "react";
import { Icon } from "./Icon";

export interface Anexo { name: string; size: number; type: string; url: string; resumo?: string }

// Lê um CSV no navegador e resume: linhas, colunas e, se houver coluna de linha
// de ônibus, as mais frequentes. Para imagens e PDF, só guarda o arquivo.
async function analisar(f: File): Promise<string | undefined> {
  if (!/\.(csv|txt)$/i.test(f.name) && !f.type.includes("csv")) return undefined;
  const text = await f.slice(0, 5_000_000).text();
  const rows = text.split(/\r?\n/).filter((l) => l.trim());
  if (!rows.length) return "Arquivo vazio.";
  const sep = (rows[0].match(/;/g)?.length ?? 0) > (rows[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const head = rows[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ""));
  const li = head.findIndex((h) => /^(linha|servico|serviço|route_short_name|route_id|line)$/i.test(h));
  let top = "";
  if (li >= 0) {
    const c = new Map<string, number>();
    rows.slice(1).forEach((r) => { const v = r.split(sep)[li]?.replace(/^"|"$/g, "").trim(); if (v) c.set(v, (c.get(v) ?? 0) + 1); });
    top = ` Linhas mais frequentes: ${[...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} (${n.toLocaleString("pt-BR")})`).join(", ")}.`;
  }
  return `${(rows.length - 1).toLocaleString("pt-BR")} registros, ${head.length} colunas (${head.slice(0, 6).join(", ")}${head.length > 6 ? "…" : ""}).${top}`;
}

export function Composer({ placeholder, onSend, attach }: { placeholder: string; onSend?: (text: string, files: Anexo[]) => void; attach?: boolean }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Anexo[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const send = () => {
    const t = text.trim();
    if (!t && !files.length) return;
    onSend?.(t, files);
    setText("");
    setFiles([]);
  };
  const add = async (list: FileList | null) => {
    if (!list) return;
    const novos = await Promise.all([...list].slice(0, 5).map(async (f) => ({ name: f.name, size: f.size, type: f.type, url: URL.createObjectURL(f), resumo: await analisar(f) })));
    setFiles((x) => [...x, ...novos]);
  };
  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}
      onDragOver={(e) => { if (attach) e.preventDefault(); }} onDrop={(e) => { if (!attach) return; e.preventDefault(); add(e.dataTransfer.files); }}>
      <label className="sr" htmlFor="composer-input">{placeholder}</label>
      <input id="composer-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} autoComplete="off" />
      {files.length ? (
        <div className="anexos">
          {files.map((f, i) => (
            <span key={f.url} className="anexo">
              {f.type.startsWith("image/") ? <img src={f.url} alt="" /> : <Icon name="doc" size={13} />}
              <span>{f.name}</span>
              <button type="button" aria-label={`Remover ${f.name}`} onClick={() => setFiles((x) => x.filter((_, k) => k !== i))}>×</button>
            </span>
          ))}
        </div>
      ) : null}
      <div className="composer-row">
        {attach ? (
          <>
            <input ref={input} type="file" hidden multiple accept="image/*,.csv,.txt,.pdf" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
            <button type="button" className="icon-btn" aria-label="Anexar arquivo ou imagem" title="Anexar imagem, CSV ou PDF" onClick={() => input.current?.click()} style={{ width: 26, height: 26, borderRadius: 7 }}><Icon name="clip" size={12} /></button>
          </>
        ) : null}
        <span className="model"><i />Equipe completa <Icon name="down" size={10} stroke={2.4} /></span>
        <button type="submit" className={"send" + (text.trim() || files.length ? " ready" : "")} aria-label="Enviar"><Icon name="up" size={11} stroke={2.6} /></button>
      </div>
    </form>
  );
}
