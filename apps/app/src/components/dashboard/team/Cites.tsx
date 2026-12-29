import s from "./Overview.module.css";

// The numbered sources a sentence of the AI's reasoning cites (OverviewIdea, Block).
export const Cites = ({ ns, dark }: { ns: number[]; dark?: boolean }) => <>{ns.map((c) =>
  <a key={c} className={dark ? s.citeDark : s.c} href="#aisrc">{c}</a>)}</>;
