/**
 * The classes of an idea's brief, from the style file of the screen that shows it (leader/briefStyles.ts, team/briefStyles.ts): the parts
 * Brief*.tsx here draw the same thing on both, each in its own look.
 */
export type BriefListStyles = Record<"section" | "label" | "list" | "row" | "num" | "main" | "text" | "title" | "sub" | "end" | "status", string>;

export type BriefStyles = BriefListStyles & Record<
  /* a source's number in a text, and in a grey panel */ "cite" | "panelCite" |
  /* a file's type */ "fileType" | "fileMain" |
  /* label and value */ "facts" | "key" | "value" |
  /* bars */ "bars" | "barLabel" | "track" | "fill" | "barValue" |
  /* timeline */ "timeline" | "step" | "stepBar" | "stepWhen" | "stepWhat" |
  /* reasoning */ "para" | "quote" | "quoteBy" | "person" | "avatar" | "role" | "split" | "side", string> & {
  owner?: string;
};
