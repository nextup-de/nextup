/** What a step's form needs from the step around it. */
export type StepFormProps = {
  slug: string;
  /** The form's id, so the unsaved-input dialog can submit it. */
  formId: string;
  /** Something is typed in the form that is not saved yet. */
  onDirty: (dirty: boolean) => void;
  demo?: boolean;
};
