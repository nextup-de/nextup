"use client";
// Dev panel (bottom-right): switch the persona, view the inbox as another desk holder, advance
// the demo clock, fill the raise page with a sample idea, demo data on for this tab, add a sample project, delete what this browser added, reset - and, on its own Design
// page, the design tweaks under review (animations on/off, old round corners, blue or black accent, the dot grid - which
// localhost can save as the default for every device). It stays open
// while settings change; a click anywhere else or Escape closes it. Demo only - sessions replace it.
// On the static demo the demo controls sit right under it (DemoControls.tsx).
// Its state in useDevPanel.ts; the "Inbox of" seats in deskPicks.ts.
import { useRouter } from "next/navigation";
import { useAct, useDemoTools, useShell, useShellState, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { meOfSeat } from "@/features/auth/identity";
import { inboxOf } from "@/features/cases/selectors";
import { DOTS_RANGE } from "@/features/design/dots";
import { devFill } from "@/components/shell/devFill";
import { saveDesignDefaultsAction } from "@/server/actions/design";
import { DemoControls } from "./DemoControls";
import { deskPicksOf } from "./deskPicks";
import { useDevPanel } from "./useDevPanel";
import styles from "./DevPanel.module.css";


export function DevPanel() {
  const { tenant, seed, S, demo, flag, href } = useWorkspace();
  const { role, persona, leadAs } = useViewer();
  const act = useAct();
  const { setDev, setPop, showToast } = useShell();
  const tools = useDemoTools();
  const { motion, setMotion, roundCorners, setRoundCorners, blackAccent, setBlackAccent, dots, dotsCustom, setDots, resetDots } = tools;
  const { dev } = useShellState();
  const { page, setPage, saved, setSaved, canSave, isDefault, box, canFill } = useDevPanel();
  const router = useRouter();
  // A running project led by whoever is looking, kept in this browser; it opens right away.
  const addSampleProject = () => { const id = tools.addSampleProject(); setDev(false); showToast("Sample project added"); router.push(href("/projects/" + encodeURIComponent(id))); };
  const saveDefault = async () => {
    const r = await saveDesignDefaultsAction(dots);
    if (r.ok) { resetDots(); setSaved("Saved as the default for every device - commit it to ship"); } else setSaved(r.error);
  };
  const isLead = role === "leader";
  const day = S.day;
  // "Inbox of": the route owners' seats, then any other seat that holds a case right now; one button per seat.
  const deskPicks = deskPicksOf(seed, S);
  const newCount = S.cases.filter((c) => !c.seed).length;
  const status = (isLead && leadAs ? persona.who.name : persona.role.label) + " · demo " + (demo ? "on" : "off") + (day ? " · +" + day + " d" : "");

  // A company with real people gets no demo controls; the actions refuse them anyway.
  if (tenant.demoTools === false) return null;

  return (
    <div className={styles.dev} ref={box} data-demo-remote={tenant.slug === "demo" ? "true" : undefined}>
      {dev && page === "design" && (
        <div className={styles.panel} role="dialog" aria-label="Design changes">
          <button type="button" className={styles.back} onClick={() => setPage("demo")}>
            <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 1L1 6l5 5" /></svg>
            Demo controls
          </button>
          <div className={styles.label}>Design changes</div>

          <button type="button" className={styles.rowBtn} onClick={() => setMotion(!motion)} aria-pressed={motion}>
            <span className={styles.rowTitle}>Animations</span>
            <span className={styles.track} data-on={motion ? "true" : undefined}><span className={styles.knob} /></span>
          </button>

          <button type="button" className={styles.rowBtn} onClick={() => setRoundCorners(!roundCorners)} aria-pressed={roundCorners}>
            <span className={styles.rowTitle}>Round corners (old)</span>
            <span className={styles.track} data-on={roundCorners ? "true" : undefined}><span className={styles.knob} /></span>
          </button>

          <button type="button" className={styles.rowBtn} onClick={() => setBlackAccent(!blackAccent)} aria-pressed={blackAccent}>
            <span className={styles.rowTitle}>Black accent (old)</span>
            <span className={styles.track} data-on={blackAccent ? "true" : undefined}><span className={styles.knob} /></span>
          </button>

          <div className={styles.subLabel}>Dot grid</div>
          <label className={styles.slider}>
            <span className={styles.sliderHead}><span className={styles.rowTitle}>Strength</span><span className={styles.value}>{dots.dotsStrength.toFixed(2)}</span></span>
            <input type="range" {...DOTS_RANGE.dotsStrength} value={dots.dotsStrength} onChange={(e) => { setDots({ dotsStrength: Number(e.target.value) }); setSaved(null); }} />
          </label>
          <label className={styles.slider}>
            <span className={styles.sliderHead}><span className={styles.rowTitle}>Spacing</span><span className={styles.value}>{dots.dotSpacing}px</span></span>
            <input type="range" {...DOTS_RANGE.dotSpacing} value={dots.dotSpacing} onChange={(e) => { setDots({ dotSpacing: Number(e.target.value) }); setSaved(null); }} />
          </label>
          <div className={styles.dotActions}>
            <button type="button" className={styles.reset} onClick={() => { resetDots(); setSaved(null); }} disabled={!dotsCustom}>Back to default</button>
            {canSave && <button type="button" className={styles.saveDefault} onClick={saveDefault} disabled={isDefault}>Set as default</button>}
          </div>
          {saved && <div className={styles.saved} role="status">{saved}</div>}

          <div className={styles.foot}>
            <span className={styles.note}>Saved in this browser</span>
            <span className={styles.keys}>Esc</span>
          </div>
        </div>
      )}
      {dev && page === "demo" && (
        <div className={styles.panel} role="dialog" aria-label="Demo controls">
          <div className={styles.label}>Viewing as</div>
          <div className={styles.roles}>
            {seed.personas.map((r) => (
              <button key={r.id} type="button" className={styles.role} data-on={role === r.id ? "true" : undefined} onClick={() => tools.setRole(r.id)}>{r.label}</button>
            ))}
          </div>

          {isLead && (
            <>
              <div className={styles.subLabel}>Inbox of</div>
              <div className={styles.personas}>
                {deskPicks.map((seat) => {
                  const on = leadAs ? leadAs === seat.id : seat.userId !== null && seat.userId === persona.who.userId;
                  const count = inboxOf(S, meOfSeat(seat.id, seed.seats)).length;
                  return (
                    <button key={seat.id} type="button" className={styles.persona} data-on={on ? "true" : undefined} onClick={() => tools.setLeadAs(seat.id)}>
                      {seat.label}{count ? <span className={styles.personaCount}>{count}</span> : null}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* +30 days walks a project to its measure checks in minutes; the server allows 1-30 days per step, on demo stages only. */}
          <div className={styles.day}>
            <span className={styles.rowTitle}>{day === 0 ? "Today" : "Today + " + day + " d"}</span>
            <span className={styles.dayBtns}>
              <button type="button" className={styles.plusDay} onClick={() => act.advanceDay(1)}>+1 day</button>
              <button type="button" className={styles.plusDay} onClick={() => act.advanceDay(30)}>+30 days</button>
            </span>
          </div>

          {canFill && (
            <button type="button" className={styles.rowBtn} onClick={() => { devFill(); setDev(false); }} title="Dev: fill a random idea">
              <span className={styles.rowTitle}>Fill a sample idea</span>
              <span className={styles.trash}>Raise</span>
            </button>
          )}

          <button type="button" className={styles.rowBtn} onClick={tools.toggleDemo} title="Off by default. Fills every page with sample cases, ideas and projects from a car plant, in this tab only, until it closes." aria-pressed={demo}>
            <span className={styles.rowTitle}>Demo data</span>
            <span className={styles.track} data-on={demo ? "true" : undefined}><span className={styles.knob} /></span>
          </button>

          {flag("projects") && (
            <button type="button" className={styles.rowBtn} onClick={addSampleProject} title="Adds a running project led by you: an idea, a goal, a baseline and three steps. In this browser only.">
              <span className={styles.rowTitle}>Add sample project</span>
              <span className={styles.trash}>+</span>
            </button>
          )}

          <button type="button" className={styles.rowBtn} onClick={tools.deleteAdded} disabled={!newCount}>
            <span className={styles.rowTitle}>Delete added cases{newCount ? " · " + newCount : ""}</span>
            <span className={styles.trash}>✕</span>
          </button>

          <button type="button" className={styles.rowBtn} onClick={() => setPage("design")}>
            <span className={styles.rowTitle}>Design changes</span>
            <svg className={styles.go} width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 1l5 5-5 5" /></svg>
          </button>

          <div className={styles.foot}>
            <button type="button" className={styles.reset} onClick={tools.resetDemo}>Reset demo</button>
            <span className={styles.keys}>Esc</span>
          </div>
        </div>
      )}
      <button type="button" className={styles.toggle} data-on={dev ? "true" : undefined} onClick={() => { setDev(!dev); setPop(null); }} title={status}>
        <span className={styles.toggleDot} />Dev
      </button>
      {/* The static demo's remote, right under the Dev button until it is dragged away (DemoControls.tsx). */}
      {tenant.slug === "demo" && <DemoControls />}
    </div>
  );
}
