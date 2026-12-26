import s from "./ProjectAi.module.css";

/** What an empty NextUp AI chat says before the first question. */
export function AiIntro({ heading, lead }: { heading: string; lead: string }) {
  return (
    <div className={s.intro}>
      <p className={s.heading}>{heading}</p>
      <p className={s.lead}>{lead}</p>
    </div>
  );
}
