// The ids of sample data (features/demo): what carries one lives in this browser only, so the server is never asked about it.

export const SAMPLE_PREFIX = "sample-";

/** Is this event's target part of the sample data? Those events stay in this browser. */
export const isSampleId = (id: string | null | undefined): boolean => Boolean(id?.startsWith(SAMPLE_PREFIX));
