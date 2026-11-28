import { Icon } from "../../../components/Icon";

interface TourHelpButtonProps {
  onClick: () => void;
}

export function TourHelpButton({ onClick }: TourHelpButtonProps) {
  return (
    <button
      type="button"
      className="tour-help"
      onClick={onClick}
      title="Refazer tour da Urca"
      aria-label="Refazer tour da Urca"
    >
      <Icon name="book" size={14} />
    </button>
  );
}
