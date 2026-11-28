interface TourApprovalDialogProps {
  open: boolean;
  onSkip: () => void;
  onStart: () => void;
}

export function TourApprovalDialog({ open, onSkip, onStart }: TourApprovalDialogProps) {
  if (!open) return null;
  return (
    <div className="tour-backdrop" role="presentation">
      <div
        className="tour-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-welcome-title"
        aria-describedby="tour-welcome-desc"
      >
        <h2 id="tour-welcome-title">Bem-vindo à Urca</h2>
        <p id="tour-welcome-desc">
          Em poucos passos mostramos como a Central detecta intervalos anormais, investiga casos e
          publica avisos para o passageiro.
        </p>
        <div className="tour-dialog-actions">
          <button type="button" className="btn" onClick={onSkip}>
            Pular
          </button>
          <button type="button" className="btn primary" onClick={onStart}>
            Começar tour
          </button>
        </div>
      </div>
    </div>
  );
}
