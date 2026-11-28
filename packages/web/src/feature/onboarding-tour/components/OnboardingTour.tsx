import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  TOUR_AUTO_START_KEY,
  TOUR_MISSING_SELECTOR_MS,
  TOUR_QUERY_PARAM,
  TOUR_QUERY_VALUE,
} from "../constants";
import { TOUR_STEPS } from "../steps";
import {
  clearTourCompleted,
  isTourCompleted,
  markTourCompleted,
} from "../tourStore";
import { TourApprovalDialog } from "./TourApprovalDialog";
import { TourCard } from "./TourCard";
import { TourHelpButton } from "./TourHelpButton";
import { TourSpotlight } from "./TourSpotlight";

type Phase = "idle" | "prompt" | "running";

function clearTutorialQuery(params: URLSearchParams, navigate: ReturnType<typeof useNavigate>, path: string) {
  if (!params.has(TOUR_QUERY_PARAM)) return;
  const next = new URLSearchParams(params);
  next.delete(TOUR_QUERY_PARAM);
  const qs = next.toString();
  navigate(qs ? `${path}?${qs}` : path, { replace: true });
}

function measure(selector: string): DOMRect | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  return el.getBoundingClientRect();
}

export function OnboardingTour() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [phase, setPhase] = useState<Phase>("idle");
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const finish = useCallback(() => {
    markTourCompleted();
    setPhase("idle");
    setIndex(0);
    setRect(null);
    clearTutorialQuery(params, navigate, location.pathname);
  }, [params, navigate, location.pathname]);

  const skip = useCallback(() => {
    markTourCompleted();
    setPhase("idle");
    setIndex(0);
    setRect(null);
    clearTutorialQuery(params, navigate, location.pathname);
  }, [params, navigate, location.pathname]);

  // Open approval dialog when ?tutorial=true and tour not done.
  useEffect(() => {
    if (phase !== "idle") return;
    const wants =
      params.get(TOUR_QUERY_PARAM) === TOUR_QUERY_VALUE ||
      sessionStorage.getItem(TOUR_AUTO_START_KEY) === "true";
    if (!wants) return;
    sessionStorage.removeItem(TOUR_AUTO_START_KEY);
    if (isTourCompleted()) {
      clearTutorialQuery(params, navigate, location.pathname);
      return;
    }
    setPhase("prompt");
  }, [params, phase, navigate, location.pathname]);

  const start = useCallback(() => {
    setIndex(0);
    setPhase("running");
    const first = TOUR_STEPS[0];
    if (first && location.pathname !== first.route) {
      navigate(first.route, { replace: true });
    }
  }, [navigate, location.pathname]);

  // Keep spotlight synced to the current step target.
  useEffect(() => {
    if (phase !== "running") return;
    const step = TOUR_STEPS[index];
    if (!step) {
      finish();
      return;
    }

    let cancelled = false;
    let tries = 0;

    const tick = () => {
      if (cancelled) return;
      const box = measure(step.selector);
      if (box) {
        setRect(box);
        return;
      }
      tries += 1;
      if (tries * 50 >= TOUR_MISSING_SELECTOR_MS) {
        if (index >= TOUR_STEPS.length - 1) finish();
        else setIndex((i) => i + 1);
        return;
      }
      window.setTimeout(tick, 50);
    };

    if (location.pathname !== step.route) {
      navigate(step.route, { replace: true });
      window.setTimeout(tick, 80);
    } else {
      tick();
    }

    const onResize = () => {
      const box = measure(step.selector);
      if (box) setRect(box);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [phase, index, location.pathname, navigate, finish]);

  const goNext = () => {
    if (index >= TOUR_STEPS.length - 1) {
      finish();
      return;
    }
    setRect(null);
    setIndex((i) => i + 1);
  };

  const goPrev = () => {
    if (index <= 0) return;
    setRect(null);
    setIndex((i) => i - 1);
  };

  const reopen = () => {
    clearTourCompleted();
    setIndex(0);
    setPhase("prompt");
    if (location.pathname !== "/central") {
      navigate(`/central?${TOUR_QUERY_PARAM}=${TOUR_QUERY_VALUE}`);
    } else if (params.get(TOUR_QUERY_PARAM) !== TOUR_QUERY_VALUE) {
      navigate(`/central?${TOUR_QUERY_PARAM}=${TOUR_QUERY_VALUE}`, { replace: true });
    }
  };

  const step = TOUR_STEPS[index];
  const onShell =
    !location.pathname.startsWith("/ponto") &&
    location.pathname !== "/" &&
    location.pathname !== "/login";

  return (
    <>
      {onShell && phase === "idle" ? <TourHelpButton onClick={reopen} /> : null}
      <TourApprovalDialog
        open={phase === "prompt"}
        onSkip={skip}
        onStart={start}
      />
      {phase === "running" && step ? (
        <>
          <TourSpotlight rect={rect} />
          <TourCard
            step={step}
            index={index}
            total={TOUR_STEPS.length}
            anchor={rect}
            onPrev={goPrev}
            onNext={goNext}
            onSkip={skip}
          />
        </>
      ) : null}
    </>
  );
}
