import { TOUR_PAD } from "../constants";

interface TourSpotlightProps {
  rect: DOMRect | null;
}

export function TourSpotlight({ rect }: TourSpotlightProps) {
  if (!rect) {
    return <div className="tour-overlay" aria-hidden="true" />;
  }
  const top = Math.max(0, rect.top - TOUR_PAD);
  const left = Math.max(0, rect.left - TOUR_PAD);
  const width = rect.width + TOUR_PAD * 2;
  const height = rect.height + TOUR_PAD * 2;
  return (
    <div className="tour-overlay" aria-hidden="true">
      <div
        className="tour-hole"
        style={{
          top,
          left,
          width,
          height,
        }}
      />
    </div>
  );
}
