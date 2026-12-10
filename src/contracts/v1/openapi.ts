// The OpenAPI document, GENERATED from the Zod contract (042 §2.5(c)).
//
// WHY GENERATED AND NOT WRITTEN. A hand-written spec is 041 §12.2's failure mode
// in document form — "a `file:line` in a decision record is a perishable claim
// about a moving tree" — made about every field and refreshed by nobody. It
// would be wrong within one merge. So: Zod is the source of truth, this file
// derives the artifact, `pnpm contracts:emit` writes it to
// `contracts/openapi.v1.json` — 042 §2.5's own path and script name — and CI
// fails when the committed file differs from the regenerated one (042 I15).
// **The generated file is COMMITTED** so a reviewer sees a contract change as a
// diff in the PR, which is what makes §2.3's additive-only rule reviewable.
//
// WHY A LOCAL CONVERTER AND NOT `zod-to-json-schema`. Adding a dependency was
// available and was not taken: the contract uses eleven Zod constructors, the
// conversion for them is fifty lines, and a lockfile change is a supply-chain
// decision this bead has no mandate to make. The converter THROWS on any
// constructor it does not know (the `default` branch below), so the failure mode
// is a loud build error rather than a silently wrong artifact — which is the
// property that matters, and the one a generic converter would also owe.
import type { ZodType } from "zod";
import { ERROR_CODES, ERROR_CODE_NAMES } from "./errors.js";
import { ROUTES, ROUTE_ALLOWLIST, type RouteSpec } from "./routes.js";

export type JsonSchema = Record<string, unknown>;

// Zod 4 keeps a schema's definition at `_zod.def`, discriminated by `type` (Zod 3 used
// `_def.typeName`). This reads only the fields the constructors below need.
interface ZodDefLike {
  type: string;
  checks?: Array<{ _zod: { def: { check: string; format?: string; minimum?: number; maximum?: number } } }>;
  [key: string]: unknown;
}

interface ZodInternals {
  _zod: { def: ZodDefLike; optin?: "optional" | "defaulted" };
}

function internals(schema: ZodType): ZodInternals["_zod"] {
  return (schema as unknown as ZodInternals)._zod;
}

/** Zod → JSON Schema for the constructors this contract uses, and no others. */
export function toJsonSchema(schema: ZodType): JsonSchema {
  const d = internals(schema).def;
  const checks = (d.checks ?? []).map((c) => c._zod.def);
  switch (d.type) {
    case "string": {
      const out: JsonSchema = { type: "string" };
      // A top-level format schema (`z.guid()`) carries its format on the def itself;
      // `z.string().uuid()`-style formats arrive as checks. Read both.
      const self = d as unknown as { check?: string; format?: string };
      for (const c of [
        ...(self.check ? [{ check: self.check, format: self.format }] : []),
        ...checks,
      ] as Array<{
        check: string;
        format?: string;
        minimum?: number;
        maximum?: number;
      }>) {
        // `z.guid()` (any 8-4-4-4-12 hex) keeps Zod 3 `.uuid()` semantics; both are format uuid on the wire.
        if (c.check === "string_format" && (c.format === "uuid" || c.format === "guid"))
          out["format"] = "uuid";
        if (c.check === "min_length" && typeof c.minimum === "number") out["minLength"] = c.minimum;
        if (c.check === "max_length" && typeof c.maximum === "number") out["maxLength"] = c.maximum;
      }
      return out;
    }
    case "number":
      return checks.some(
        (c) => c.check === "number_format" && (c.format === "safeint" || c.format === "int32")
      )
        ? { type: "integer" }
        : { type: "number" };
    case "boolean":
      return { type: "boolean" };
    case "unknown":
    case "any":
      return {};
    case "literal": {
      const values = d["values"] as unknown[];
      if (values.length !== 1) {
        throw new Error("openapi: multi-value z.literal is not supported; add it to toJsonSchema.");
      }
      return { const: values[0] };
    }
    case "enum":
      return { type: "string", enum: Object.values(d["entries"] as Record<string, string>) };
    case "array":
      return { type: "array", items: toJsonSchema(d["element"] as ZodType) };
    case "record":
      return { type: "object", additionalProperties: toJsonSchema(d["valueType"] as ZodType) };
    case "nullable":
      return { anyOf: [toJsonSchema(d["innerType"] as ZodType), { type: "null" }] };
    case "optional":
    case "default":
      return toJsonSchema(d["innerType"] as ZodType);
    case "object": {
      // A `.refine()` in Zod 4 adds a custom check to this same object instead of wrapping
      // it (Zod 3's ZodEffects), so refined objects arrive here directly.
      const shape = d["shape"] as Record<string, ZodType>;
      const properties: JsonSchema = {};
      const required: string[] = [];
      for (const [key, value] of Object.entries(shape)) {
        properties[key] = toJsonSchema(value);
        // Required-ness comes from what the validator accepts, NOT from the constructor
        // name. Zod 4 marks a key the object may omit with `optin` ("optional" for
        // `.optional()`, "defaulted" for `.default()`). A bare `z.unknown()` carries no
        // optin and IS rejected when absent in Zod 4 (Zod 3 accepted it), so it is listed
        // as required. An artifact that disagrees with the validator in either direction
        // is a contract that lies.
        if (internals(value).optin === undefined) required.push(key);
      }
      // `additionalProperties: false` is a CLAIM that unknown keys are rejected,
      // and only `.strict()` rejects them — a plain `z.object()` STRIPS them and
      // a passthrough keeps them. Saying false for a stripping schema describes a
      // stricter API than the one that runs, which is how a client learns to fear
      // a field the server would have ignored. In Zod 4 `.strict()` sets a `never` catchall.
      const catchall = d["catchall"] as ZodType | undefined;
      const strict = catchall !== undefined && internals(catchall).def.type === "never";
      const out: JsonSchema = {
        type: "object",
        properties,
        ...(strict ? { additionalProperties: false } : {}),
      };
      if (required.length > 0) out["required"] = required;
      return out;
    }
    default:
      throw new Error(
        `openapi: unsupported Zod constructor ${d.type}. Add it to toJsonSchema rather than ` +
          `letting the generated artifact describe a fiction (042 §3.3 property 3).`
      );
  }
}

const ERROR_ENVELOPE_SCHEMA: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["error"],
  properties: {
    error: {
      type: "object",
      additionalProperties: false,
      required: ["code", "message", "details", "correlation_id", "retryable"],
      properties: {
        code: { type: "string", enum: ERROR_CODE_NAMES },
        message: { type: "string" },
        details: { type: "object" },
        correlation_id: { type: "string" },
        retryable: { type: "boolean" },
      },
    },
  },
};

function pathTemplate(route: RouteSpec): string {
  return route.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

function parametersFor(route: RouteSpec): JsonSchema[] {
  const params: JsonSchema[] = [];
  for (const match of route.path.matchAll(/:([A-Za-z0-9_]+)/g)) {
    params.push({
      name: match[1],
      in: "path",
      required: true,
      schema: { type: "string", format: "uuid" },
    });
  }
  // The QUERY, for a route whose input arrives in one (E03-B06). Emitted from
  // the same Zod object the handler validates against, so the artifact cannot
  // describe a parameter set the server does not enforce.
  if (route.query) {
    const schema = toJsonSchema(route.query);
    const properties = (schema["properties"] ?? {}) as Record<string, JsonSchema>;
    const required = new Set((schema["required"] ?? []) as string[]);
    for (const [name, propertySchema] of Object.entries(properties)) {
      params.push({ name, in: "query", required: required.has(name), schema: propertySchema });
    }
  }
  // 042 §5.1 CLASS TWO (v1.4.3): a provider callback takes no `Idempotency-Key`,
  // so the document must not declare one as required. Emitting it anyway would
  // describe a header Shopify cannot send and this server does not demand —
  // §3.3 property 3's fiction, in the one place a partner would build against
  // it. The exemption is a declared field on the route, never an inference from
  // the method.
  if (route.mutating && route.idempotency === undefined) {
    params.push({
      name: "Idempotency-Key",
      in: "header",
      required: true,
      description: "Minted when the operator acts, replayed unchanged. Scoped per shop.",
      schema: { type: "string", minLength: 1, maxLength: 200 },
    });
  }
  params.push({
    name: "x-correlation-id",
    in: "header",
    required: false,
    description: "Joins this request to a caller's own trace. Generated when absent.",
    schema: { type: "string" },
  });
  return params;
}

export function buildOpenApiDocument(): JsonSchema {
  const paths: Record<string, JsonSchema> = {};

  for (const route of ROUTES) {
    const template = pathTemplate(route);
    // A route that streams bytes declares `response: null` and its media type.
    // `string/binary` is OpenAPI's own spelling for "the body is the file"; the
    // alternative — inventing a Zod object for a photograph — would put a
    // fiction in the artifact, which is the failure the converter's throwing
    // `default` branch exists to prevent.
    const successMediaType = route.responseMediaType ?? "application/json";
    const successSchema = route.response
      ? toJsonSchema(route.response)
      : { type: "string", format: "binary" };
    const responses: JsonSchema = {
      [String(route.successStatus)]: {
        description: "Success",
        content: { [successMediaType]: { schema: successSchema } },
      },
    };
    for (const code of route.errors) {
      const status = String(ERROR_CODES[code].status);
      const existing = responses[status] as { description: string } | undefined;
      responses[status] = {
        description: existing ? `${existing.description}, ${code}` : code,
        content: { "application/json": { schema: ERROR_ENVELOPE_SCHEMA } },
      };
    }
    const operation: JsonSchema = {
      summary: route.summary,
      parameters: parametersFor(route),
      responses,
    };
    if (route.request) {
      operation["requestBody"] = {
        required: true,
        content: { "application/json": { schema: toJsonSchema(route.request) } },
      };
    }
    paths[template] = { ...(paths[template] ?? {}), [route.method.toLowerCase()]: operation };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Longbox API",
      version: "1.0.0",
      description:
        "The versioned Longbox surface. Within v1, change is ADDITIVE ONLY: a new optional " +
        "request field, a new response field, a new error code or a new route stays in v1; " +
        "removing or renaming a field, making an optional field required, tightening a " +
        "validation rule, or changing what an error code means is v2. A retired code is " +
        "retired forever.",
    },
    // The paths below are absolute and already carry `/api/v1`, so the server
    // is the origin itself: the client is served from the same process (042 §2.2).
    servers: [{ url: "/", description: "Same-origin" }],
    paths,
    components: {
      schemas: { ErrorEnvelope: ERROR_ENVELOPE_SCHEMA },
    },
    "x-longbox-error-registry": Object.fromEntries(
      ERROR_CODE_NAMES.map((code) => [
        code,
        {
          status: ERROR_CODES[code].status,
          retryable: ERROR_CODES[code].retryable,
          operator_renderable: ERROR_CODES[code].operatorRenderable,
          copy_row: ERROR_CODES[code].copyRow,
        },
      ])
    ),
    "x-longbox-route-allowlist": ROUTE_ALLOWLIST.map((row) => ({
      method: row.method,
      path: row.path,
      kind: row.kind,
      reason: row.reason,
      closing_bead: row.closingBead ?? null,
    })),
  };
}

/** The exact bytes `docs/openapi.json` holds. Two writers of one format is one too many. */
export function renderOpenApiDocument(): string {
  return `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`;
}
