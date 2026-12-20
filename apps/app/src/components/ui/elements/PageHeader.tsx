import s from "./elements.module.css";

/** A page's title: the same size and test id as SettingsHead, for pages outside Settings. */
export function PageHeader({ title, lede, action }: { title: string; lede?: string; action?: React.ReactNode }) {
  return (
    <header className={s.head} data-testid="page-header">
      <div className={s.headText}>
        <h1 className={s.title}>{title}</h1>
        {lede ? <p className={s.lede}>{lede}</p> : null}
      </div>
      {action ? <div className={s.headAction}>{action}</div> : null}
    </header>
  );
}
