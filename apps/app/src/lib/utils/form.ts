// Reading one field of a submitted form. Pure.

/** The field as sent; "" when it is missing or a file. */
export const formText = (form: FormData, key: string): string => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

/** The field trimmed; "" when it is missing or a file. */
export const formTrimmed = (form: FormData, key: string): string => formText(form, key).trim();
