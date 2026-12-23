// One plain object stands in for the workspace's five parts, so a component test names only the fields its screen reads.
type Fields = Record<string, unknown> & { act?: unknown };

/**
 * For a test's mock of `@/components/workspace/contexts`:
 * `vi.mock("@/components/workspace/contexts", async (load) => (await import("<path>/helpers/workspace")).partsFrom(await load(), () => ctx));`
 */
export function partsFrom(real: object, fields: () => Fields) {
  return { ...real, useWorkspace: fields, useViewer: fields, useLook: fields, useShell: fields, useDemoTools: fields, useAct: () => fields().act };
}
