"use client";
// One card of the Feed (FeedView): who raised it, where and when, a cover with the case's key number, the title, the
// latest event, and Support with its count. The card opens the idea page.
import { useWorkspace } from "@/components/workspace/contexts";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import { feedCover, feedStage } from "@/features/cases/feed";
import { useT } from "@/i18n/client";
import s from "./Feed.module.css";
import { libraryCoverFor, sampleCoverFor } from "@/features/cases/thumbs";
import { ago, type FeedItem } from "./feedItems";
import { Check, quietCount, UpArrow } from "./feedMarks";

type Props = { x: FeedItem; k: number; latest: string | null; avatars: { name: string; me: boolean }[]; open: (id: string) => void; support: (x: FeedItem) => void };

export function FeedCard({ x, k, latest, avatars, open, support }: Props) {
  const t = useT();
  const { log, locale } = useWorkspace();
  const { c } = x, st = feedStage(c, locale);
  // Until covers are generated per idea (docs/AI_COVERS.md): the sample idea's own picture and
  // text, else a library picture with its text (features/cases/thumbs.ts).
  const pic = sampleCoverFor(c) ?? libraryCoverFor(c.id);
  const own = pic ?? feedCover(c, x.backing.length);
  const cover = { stat: own.stat, hook: own.hook, image: pic?.src ?? null, fit: pic?.fit ?? 1 };
  return (
    <div className={s.open} role="link" tabIndex={0} data-screen-label="Feed card" style={{ animationDelay: k * 70 + "ms" }}
      onClick={() => open(c.id)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) open(c.id); }}>
      <div className={s.aiImg}>
        {cover.image && cover.fit > 0 && (
          // eslint-disable-next-line @next/next/no-img-element -- a fixed 16:9 cover, placed by Step 3 (scale + mask)
          <img src={cover.image} alt="" className={s.coverImg} loading="lazy" data-placed={cover.fit < 1 ? "true" : undefined}
            style={cover.fit < 1 ? ({ "--fit": cover.fit } as React.CSSProperties) : undefined} />
        )}
        <div className={s.scrim} aria-hidden="true" />
        <div className={s.cardHead}>
          <PersonFace name={c.from} />
          <div className={s.cardNames}>
            <span className={s.author}>{c.from}</span>
            <span className={s.dept}>{c.fromDept ? <DeptChip name={c.fromDept} /> : null}{c.fromDept && (x.site || log.day - c.raisedDay >= 0) ? " · " : ""}{[x.site, ago(t, log.day - c.raisedDay)].filter(Boolean).join(" · ")}</span>
          </div>
          <span className={s.stage} data-tone={st.tone}>{st.label}</span>
        </div>
        <div className={s.coverText}>
          <div className={s.cardTitles}>
            <span className={s.coverStat} data-long={cover.stat.length >= 7 ? "true" : undefined}>{cover.stat}</span>
            {cover.hook && <span className={s.coverHook}>{cover.hook}</span>}
          </div>
        </div>
      </div>
      <h3 className={s.title}>{c.title}</h3>
      {latest && <span className={s.latest} data-testid="feed-latest">{latest}</span>}
      <div className={s.cardFoot}>
        <div className={s.supporters}>
          {avatars.map((a) => <PersonFace key={a.name} name={a.name} size="sm" />)}
        </div>
        <button type="button" className={s.toggleSupport} data-on={x.supported ? "true" : undefined} aria-pressed={x.supported}
          onClick={(e) => { e.stopPropagation(); support(x); }}>
          {x.supported ? <Check size={13} /> : <UpArrow size={13} w={2.6} />}{x.supported ? t("team.feedSupported") : t("team.feedSupport")}{quietCount(x.backing.length, s.supCount)}
        </button>
        {x.comments > 0 && <span className={s.commentCount}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" /></svg>
          {x.comments}
        </span>}
        <span className={s.label} />
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--nh-ghost)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
      </div>
    </div>
  );
}
