import s from "./elements.module.css";

/** Takes the place of a number for a group under 5 people; it never shows the count behind it. */
export function TooFewToShow({ title, why }: { title: string; why: string }) {
  return (
    <div className={s.tooFew} data-testid="too-few-to-show">
      <span className={s.tooFewTitle}>{title}</span>
      <span className={s.tooFewWhy}>{why}</span>
    </div>
  );
}
