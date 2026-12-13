import { afterEach, describe, expect, it } from "bun:test";
import { sendViaSequenzy } from "./sequenzy";

describe("sendViaSequenzy", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("posts transactional HTML payload to Sequenzy API", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedInit = init;
      return new Response(
        JSON.stringify({ success: true, emailSendId: "send_123" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const result = await sendViaSequenzy(
      {
        from: "noreply@example.com",
        to: "user@example.com",
        subject: "Welcome",
        html: "<p>Hello</p>",
      },
      { apiKey: "sq_test_key" },
    );

    expect(result.emailSendId).toBe("send_123");
    expect(capturedUrl).toBe(
      "https://api.sequenzy.com/api/v1/transactional/send",
    );
    expect(capturedInit?.method).toBe("POST");
    expect((capturedInit?.headers as Record<string, string>).Authorization).toBe(
      "Bearer sq_test_key",
    );
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      to: "user@example.com",
      from: "noreply@example.com",
      subject: "Welcome",
      body: "<p>Hello</p>",
    });
  });

  it("throws on API failure without leaking key", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: false, error: "Invalid key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;

    let caught: Error | undefined;
    try {
      await sendViaSequenzy(
        {
          from: "noreply@example.com",
          to: "user@example.com",
          subject: "Fail",
          html: "<p>Fail</p>",
        },
        { apiKey: "sq_secret_token" },
      );
    } catch (err) {
      caught = err as Error;
    }

    expect(caught?.message).toContain("401");
    expect(caught?.message).not.toContain("sq_secret_token");
  });
});
