// Review of 18 Dec 2026, finding 8: AUTH_SECRET signs every session and the admin cookie. On a stack with a database it
// must have at least 32 characters and not be a known placeholder, also over plain http (behind a proxy, or an origin
// set to http by mistake). The laptop and the local demo without a database keep the old rule.
import { describe, expect, it } from "vitest";
import { AUTH_SECRET_MIN, describeEnvironment, usableAuthSecret } from "@/features/admin/environment";

const DB = { DATABASE_URL: "postgresql://x@db/nextup", APP_ORIGIN: "http://localhost:3000" };
const LONG = "f".repeat(AUTH_SECRET_MIN);

describe("usableAuthSecret with a database", () => {
  it("refuses the placeholder and other known examples, over http too", () => {
    for (const v of ["change-me", "CHANGE-ME ", "changeme", "secret", "password"]) expect(usableAuthSecret(v, DB)).toBeNull();
  });

  it("refuses anything shorter than 32 characters", () => {
    expect(usableAuthSecret("f".repeat(AUTH_SECRET_MIN - 1), DB)).toBeNull();
    expect(usableAuthSecret("a-very-long-secret-value-123456", DB)).toBeNull(); // 31
    expect(usableAuthSecret(LONG, DB)).toBe(LONG);
  });

  it("refuses nothing that is not set", () => expect(usableAuthSecret(undefined, DB)).toBeNull());

  it("what install.sh and rotate-keys.sh write (openssl rand -hex 32) is accepted", () => {
    expect(usableAuthSecret("0123456789abcdef".repeat(4), DB)).not.toBeNull();
  });
});

describe("usableAuthSecret without a database (the laptop, the local demo)", () => {
  it("keeps today's rule: the placeholder works over http, not over https", () => {
    expect(usableAuthSecret("change-me", { APP_ORIGIN: "http://localhost:3000" })).toBe("change-me");
    expect(usableAuthSecret("change-me", { APP_ORIGIN: "https://demo.example.com" })).toBeNull();
    expect(usableAuthSecret("short", { APP_ORIGIN: "http://localhost:3000" })).toBe("short");
  });
});

describe("/admin/connections", () => {
  const env = { ...DB, ADMIN_ACCESS_CODE: "another-long-enough-random-code", TENANT_MODE: "path", APP_DOMAIN: "localhost:3000" };
  const row = (secret: string) => describeEnvironment({ ...env, AUTH_SECRET: secret }).find((r) => r.label === "AUTH_SECRET");

  it("shows a secret the stack refuses as bad, and says why, without its value", () => {
    const short = row("a-twenty-char-secret");
    expect(short?.tone).toBe("bad");
    expect(short?.value).toContain("at least 32");
    expect(JSON.stringify(short)).not.toContain("a-twenty-char-secret");
    expect(row("secret")?.tone).toBe("bad");
    expect(row(LONG)?.tone).toBe("ok");
  });
});
