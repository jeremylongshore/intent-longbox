// L3: the Zod → JSON-Schema converter (042 §2.5).
//
// It exists because the generated artifact is the thing E14-B04 will build
// contract tests from and E17-B01 will hand a partner, so a converter that is
// subtly wrong ships a contract that lies. Two of its rules were wrong in the
// first version and the invariant review caught both — this file is what would
// have caught them first, and both cases are pinned below by name.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toJsonSchema } from "../src/contracts/v1/openapi.js";

describe("required-ness follows what the validator accepts, not a typeName check", () => {
  it("lists a BARE z.unknown() as required, because Zod 4 rejects its absence", () => {
    // Zod 3 accepted `{}` for `z.object({ a: z.unknown() })`; Zod 4 does not. The
    // artifact must agree with the validator either way, so the converter reads Zod's
    // own key-optionality (`optin`) instead of guessing from the constructor. Contract
    // fields that may be omitted are spelled `z.unknown().optional()`.
    expect(z.object({ a: z.unknown() }).safeParse({}).success).toBe(false);
    expect(toJsonSchema(z.object({ a: z.unknown() }))["required"]).toEqual(["a"]);
    expect(z.object({ a: z.unknown().optional() }).safeParse({}).success).toBe(true);
    expect(toJsonSchema(z.object({ a: z.unknown().optional() }))["required"]).toBeUndefined();
  });

  it("keeps a plain field required and drops an .optional() one", () => {
    const schema = z.object({ kept: z.string(), gone: z.string().optional() });
    expect(toJsonSchema(schema)["required"]).toEqual(["kept"]);
  });

  it("treats a .default() field as optional on the wire, because the client may omit it", () => {
    expect(toJsonSchema(z.object({ d: z.array(z.string()).default([]) }))["required"]).toBeUndefined();
  });

  it("treats a .nullable() field as REQUIRED — null is a value a client must send", () => {
    expect(toJsonSchema(z.object({ n: z.string().nullable() }))["required"]).toEqual(["n"]);
  });

  it("omits `required` entirely when nothing is", () => {
    expect(Object.keys(toJsonSchema(z.object({ a: z.string().optional() })))).not.toContain("required");
  });
});

describe("additionalProperties claims only what the schema enforces", () => {
  it("says false ONLY for .strict()", () => {
    expect(toJsonSchema(z.object({ a: z.string() }).strict())["additionalProperties"]).toBe(false);
  });

  it("says nothing for a plain object, which STRIPS rather than rejects", () => {
    // The second wrong rule. A plain `z.object()` accepts an unknown key and
    // drops it; publishing `additionalProperties: false` teaches a client to fear
    // a field the server would have ignored.
    expect(z.object({ a: z.string() }).safeParse({ a: "x", extra: 1 }).success).toBe(true);
    expect(toJsonSchema(z.object({ a: z.string() }))).not.toHaveProperty("additionalProperties");
  });
});

describe("the constructors this contract actually uses", () => {
  it("converts a string with its uuid format and its length bounds", () => {
    expect(toJsonSchema(z.string().uuid())).toEqual({ type: "string", format: "uuid" });
    expect(toJsonSchema(z.string().min(1).max(200))).toEqual({
      type: "string",
      minLength: 1,
      maxLength: 200,
    });
  });

  it("distinguishes an integer from a number", () => {
    expect(toJsonSchema(z.number().int())).toEqual({ type: "integer" });
    expect(toJsonSchema(z.number())).toEqual({ type: "number" });
  });

  it("converts an enum to its exact value list — 019 T7's band words ride on this", () => {
    expect(toJsonSchema(z.enum(["high", "medium", "low"]))).toEqual({
      type: "string",
      enum: ["high", "medium", "low"],
    });
  });

  it("converts a nullable to an anyOf carrying null", () => {
    expect(toJsonSchema(z.string().nullable())).toEqual({
      anyOf: [{ type: "string" }, { type: "null" }],
    });
  });

  it("converts arrays, records, literals and unknown", () => {
    expect(toJsonSchema(z.array(z.string()))).toEqual({ type: "array", items: { type: "string" } });
    expect(toJsonSchema(z.record(z.string(), z.unknown()))).toEqual({
      type: "object",
      additionalProperties: {},
    });
    expect(toJsonSchema(z.literal("accepted"))).toEqual({ const: "accepted" });
    expect(toJsonSchema(z.unknown())).toEqual({});
  });

  it("unwraps a .refine() to the schema it refines", () => {
    // `priceRequest` is a refined object (title-or-query); without this the
    // emitter would throw on the route that needs it most.
    const refined = z.object({ a: z.string().optional() }).refine(() => true);
    expect(toJsonSchema(refined)).toEqual({ type: "object", properties: { a: { type: "string" } } });
  });

  it("THROWS on a constructor it does not know, rather than emitting a fiction", () => {
    // The property that makes a hand-written converter defensible: an unsupported
    // shape is a loud build failure, not a silently wrong artifact.
    expect(() => toJsonSchema(z.date())).toThrow(/unsupported Zod constructor/);
  });
});
