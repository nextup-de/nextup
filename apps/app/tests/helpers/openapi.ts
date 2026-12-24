// Checks on the OpenAPI document features/api/openapi.ts makes: its shape, and the text committed as docs/api/openapi.json.
import { buildOpenApi } from "@/features/api/openapi";

function resolves(doc: unknown, pointer: string): boolean {
  let node: unknown = doc;
  for (const raw of pointer.slice(2).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (typeof node !== "object" || node === null || !(key in node)) return false;
    node = (node as Record<string, unknown>)[key];
  }
  return true;
}

function collectRefs(node: unknown, out: string[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, out);
  } else if (typeof node === "object" && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      if (key === "$ref" && typeof value === "string") out.push(value);
      else collectRefs(value, out);
    }
  }
}

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];

function paramsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

/** Problems found in an OpenAPI document; empty when it is sound. */
export function validateOpenApi(doc: unknown): string[] {
  if (typeof doc !== "object" || doc === null) return ["document is not an object"];
  const problems: string[] = [];
  const d = doc as Record<string, unknown>;
  if (typeof d.openapi !== "string" || !/^3\.1\.\d+/.test(d.openapi)) problems.push("openapi must be version 3.1.x");
  const info = d.info as Record<string, unknown> | undefined;
  if (!info || typeof info.title !== "string" || !info.title) problems.push("info.title is missing");
  if (!info || typeof info.version !== "string" || !info.version) problems.push("info.version is missing");
  if (typeof d.paths !== "object" || d.paths === null) {
    problems.push("paths is missing");
    return problems;
  }

  const ids = new Set<string>();
  for (const [path, rawItem] of Object.entries(d.paths)) {
    const item = (rawItem ?? {}) as Record<string, unknown>;
    const templated = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
    for (const method of METHODS) {
      const op = item[method] as Record<string, unknown> | undefined;
      if (!op) continue;
      const label = `${method.toUpperCase()} ${path}`;
      const declared = new Set(
        [...paramsOf(item.parameters), ...paramsOf(op.parameters)]
          .filter((p) => p.in === "path" && typeof p.name === "string")
          .map((p) => p.name as string),
      );
      for (const name of templated) {
        if (!declared.has(name)) problems.push(`${label}: path parameter {${name}} is not declared`);
      }
      const id = op.operationId;
      if (typeof id !== "string" || !id) problems.push(`${label}: operationId is missing`);
      else if (ids.has(id)) problems.push(`operationId ${id} is not unique`);
      else ids.add(id);
    }
  }

  const refs: string[] = [];
  collectRefs(doc, refs);
  for (const r of new Set(refs)) {
    if (!r.startsWith("#/") || !resolves(doc, r)) problems.push(`$ref ${r} does not resolve`);
  }
  return problems;
}

/** The text of docs/api/openapi.json: two-space JSON and a final newline. */
export function renderOpenApi(): string {
  return `${JSON.stringify(buildOpenApi(), null, 2)}\n`;
}
