// A project as the Collaboration lists name it: its label and title.
import { projectLabel } from "@/features/projects/selectors";

export const ref = (p: { id: string; number: number; title: string }) => projectLabel(p) + " · " + p.title;
