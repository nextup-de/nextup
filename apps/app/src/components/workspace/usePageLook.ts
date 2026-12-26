"use client";
// The dev panel's page-wide look switches, from this browser's prefs onto <html>: animations, round corners,
// the black accent and the Ground's dot grid.
import { useEffect, useMemo } from "react";
import { normalizeDots } from "@/features/design/dots";
import type { BrowserPrefs } from "@/lib/browser-prefs";

export function usePageLook(prefs: BrowserPrefs) {
  const motion = prefs.motion ?? true;
  // Animations off is a page-wide switch: globals.css stops every transition and keyframe under it.
  useEffect(() => {
    if (motion) delete document.documentElement.dataset.motion;
    else document.documentElement.dataset.motion = "off";
  }, [motion]);
  // Round corners is page-wide too: globals.css unsets the --radius-* tokens under it.
  const roundCorners = prefs.roundCorners ?? false;
  useEffect(() => {
    if (roundCorners) document.documentElement.dataset.corners = "round";
    else delete document.documentElement.dataset.corners;
  }, [roundCorners]);
  // Black accent is page-wide too: globals.css points the --nh-brand* tokens at black under it.
  const blackAccent = prefs.blackAccent ?? false;
  useEffect(() => {
    if (blackAccent) document.documentElement.dataset.accent = "black";
    else delete document.documentElement.dataset.accent;
  }, [blackAccent]);
  // The dot grid: this browser's values when it has any, else the config default the Ground carries.
  const { dotsStrength, dotSpacing } = prefs;
  const dotsCustom = dotsStrength !== undefined || dotSpacing !== undefined;
  const dots = useMemo(() => normalizeDots({ dotsStrength, dotSpacing }), [dotsStrength, dotSpacing]);
  useEffect(() => {
    const st = document.documentElement.style;
    if (dotsStrength === undefined) st.removeProperty("--dots-strength"); else st.setProperty("--dots-strength", String(dotsStrength));
    if (dotSpacing === undefined) st.removeProperty("--dot-spacing"); else st.setProperty("--dot-spacing", dotSpacing + "px");
  }, [dotsStrength, dotSpacing]);
  return { motion, roundCorners, blackAccent, dots, dotsCustom };
}
