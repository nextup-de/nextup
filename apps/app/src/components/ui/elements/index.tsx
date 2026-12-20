// The elements every page without its own Paper frame is built from (Paper: "New for the pilot pages").
// Props in, JSX out: every word comes in as a prop, from the caller's catalog. Server and client pages can
// use these; DataTable's `render` is a function, so only a client component can pass it.
export { Banner } from "./Banner";
export { ConfirmDialog } from "./ConfirmDialog";
export { DataTable, type Column } from "./DataTable";
export { DeptChip } from "./DeptChip";
export { EditDrawer } from "./EditDrawer";
export { Fold } from "./Fold";
export { PageHeader } from "./PageHeader";
export { PersonFace } from "./PersonFace";
export { ProgressBar } from "./ProgressBar";
export { RowMenu } from "./RowMenu";
export { SecretOnce } from "./SecretOnce";
export { SectionCard } from "./SectionCard";
export { Tabs } from "./Tabs";
export { TooFewToShow } from "./TooFewToShow";
export { ShowAll, useCapped,  } from "./capped";
