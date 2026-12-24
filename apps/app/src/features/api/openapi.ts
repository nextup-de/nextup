// OpenAPI 3.1 document for API v1, generated from the `ApiV1` table alone (ADR 0003).
// No endpoint logic lives here: `buildOpenApi()` describes. The tests check its shape (tests/helpers/openapi.ts).
import { z } from "zod";
import * as contracts from "@nextup/contracts/public";
import { ApiV1 } from "@nextup/contracts/public";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

/** Model schemas published under `components.schemas`, next to every `ApiV1*` export of api-v1.ts. */
const MODEL_NAMES = ["Person", "OrgUnit", "Role", "RoleHolder", "CaseRef", "Decision", "ProjectRef"] as const;

const ERROR_STATUS: readonly { status: string; description: string }[] = [
  { status: "400", description: "Bad request: the query or body does not match the schema." },
  { status: "401", description: "Unauthorized: the bearer token is missing, unknown or revoked." },
  { status: "403", description: "Forbidden: the token does not hold the scope this operation needs." },
  { status: "404", description: "Not found." },
  { status: "429", description: "Rate limited: slow down and retry." },
  { status: "500", description: "Internal error." },
];

const exported = contracts as Record<string, unknown>;

function componentSchemas(): JsonObject {
  const registry = z.registry<{ id: string }>();
  const names = [...Object.keys(exported).filter((n) => n.startsWith("ApiV1")), ...MODEL_NAMES].sort();
  for (const name of names) {
    const schema = exported[name];
    // The query is described as parameters, not as a schema.
    if (schema instanceof z.ZodType && name !== "ApiV1ListQuery") registry.add(schema, { id: name });
  }
  const out = z.toJSONSchema(registry, {
    target: "draft-2020-12",
    io: "output",
    uri: (id: string) => `#/components/schemas/${id}`,
  } as never) as unknown as { schemas: Record<string, JsonObject> };
  const schemas: JsonObject = {};
  for (const name of Object.keys(out.schemas).sort()) {
    const { $schema: _schema, $id: _id, ...rest } = out.schemas[name];
    void _schema;
    void _id;
    schemas[name] = rest;
  }
  return schemas;
}

function ref(name: string): JsonObject {
  return { $ref: `#/components/schemas/${name}` };
}

/** The export name of an endpoint's schema, so operations point at `components.schemas`. */
function nameOf(schema: z.ZodType): string {
  for (const [name, value] of Object.entries(exported)) {
    if (value === schema && name.startsWith("ApiV1")) return name;
  }
  throw new Error("openapi: an endpoint uses a schema that is not an exported ApiV1 schema");
}

function queryParameters(query: z.ZodType): JsonObject[] {
  const json = z.toJSONSchema(query, { io: "input" }) as unknown as {
    properties?: Record<string, JsonObject>;
    required?: string[];
  };
  const required = new Set(json.required ?? []);
  return Object.entries(json.properties ?? {}).map(([name, schema]) => ({
    name,
    in: "query",
    required: required.has(name),
    schema,
  }));
}

export function buildOpenApi(): JsonObject {
  const base = ApiV1.base.replace("[company]", "{company}");
  const paths: JsonObject = {};
  for (const e of ApiV1.endpoints) {
    const path = `${base}${e.path}`;
    const parameters: JsonObject[] = [
      { name: "company", in: "path", required: true, description: "Company slug.", schema: { type: "string" } },
    ];
    if (e.path.includes("{id}")) {
      parameters.push({ name: "id", in: "path", required: true, schema: { type: "string" } });
    }
    if (e.query) parameters.push(...queryParameters(e.query));

    const responses: JsonObject = {
      [e.method === "POST" ? "201" : "200"]: {
        description: "Success.",
        content: { "application/json": { schema: ref(nameOf(e.response)) } },
      },
    };
    for (const { status, description } of ERROR_STATUS) {
      responses[status] = { description, content: { "application/json": { schema: ref("ApiV1Error") } } };
    }

    const operation: JsonObject = {
      operationId: e.id,
      tags: [e.id.split(".")[0]],
      parameters,
      security: [{ bearerAuth: [] }],
      "x-nextup-scope": e.scope,
      responses,
    };
    if (e.request) {
      operation.requestBody = {
        required: true,
        content: { "application/json": { schema: ref(nameOf(e.request)) } },
      };
    }
    const item = (paths[path] ?? {}) as JsonObject;
    item[e.method.toLowerCase()] = operation;
    paths[path] = item;
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "NextUp API",
      version: String(ApiV1.version),
      description: "Public API v1: cases, decisions, projects and the org chart. Authenticate with a company bearer token.",
    },
    servers: [{ url: "/" }],
    security: [{ bearerAuth: [] }],
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      schemas: componentSchemas(),
    },
  };
}
