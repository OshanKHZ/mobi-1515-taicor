import { useState } from "react";
import { Icon } from "./Icon";

export function Composer({ placeholder, onSend }: { placeholder: string; onSend?: (text: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    const t = text.trim();
    if (!t) return;
    onSend?.(t);
    setText("");
  };
  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label className="sr" htmlFor="composer-input">{placeholder}</label>
      <input id="composer-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} autoComplete="off" />
      <div className="composer-row">
        <button type="button" className="icon-btn" aria-label="Anexar" style={{ width: 26, height: 26, borderRadius: 7 }}><Icon name="clip" size={12} /></button>
        <span className="model"><i />Equipe completa <Icon name="down" size={10} stroke={2.4} /></span>
        <button type="submit" className={"send" + (text.trim() ? " ready" : "")} aria-label="Enviar"><Icon name="up" size={11} stroke={2.6} /></button>
      </div>
    </form>
  );
}
