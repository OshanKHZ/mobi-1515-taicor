import { Composition, staticFile } from "remotion";
import { Film, type FilmProps } from "./Film";
import { FPS, resolveEvents, type Cues, type EventDef } from "./cues";

export const Root = () => (
  <Composition
    id="Film"
    component={Film}
    fps={FPS}
    width={1920}
    height={1080}
    durationInFrames={FPS * 60}
    defaultProps={{ cues: null, ev: {} } as FilmProps}
    calculateMetadata={async () => {
      const cues: Cues = await fetch(staticFile("cues.json")).then((r) => r.json());
      const { events }: { events: EventDef[] } = await fetch(staticFile("events.json")).then((r) => r.json());
      return { durationInFrames: Math.ceil(cues.duration * FPS), props: { cues, ev: resolveEvents(cues, events) } };
    }}
  />
);
