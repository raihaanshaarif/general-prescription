import { describe, it, expect, afterEach } from "@jest/globals";
import { getClientIP } from "@/lib/rate-limit";

const h = (xff?: string) => new Headers(xff ? { "x-forwarded-for": xff } : {});

describe("getClientIP", () => {
  afterEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  it("ignores a client-forged first entry and uses the one our proxy appended", () => {
    expect(getClientIP(h("6.6.6.6, 203.0.113.7"))).toBe("203.0.113.7");
  });

  it("counts back past several proxies", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(getClientIP(h("6.6.6.6, 203.0.113.7, 10.0.0.2"))).toBe("203.0.113.7");
  });

  it("handles a single entry and a missing header", () => {
    expect(getClientIP(h("203.0.113.7"))).toBe("203.0.113.7");
    expect(getClientIP(h())).toBe("unknown");
  });
});
