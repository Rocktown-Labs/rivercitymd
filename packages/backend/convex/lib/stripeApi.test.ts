import { afterEach, describe, expect, test, vi } from "vitest";
import {
  STRIPE_API_VERSION,
  extractStripeInvoiceSubscriptionId,
  extractStripePromotionCodeCoupon,
  stripeApiCall,
} from "./stripeApi";

describe("stripeApi helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("extractStripeInvoiceSubscriptionId reads 2025-09-30.clover parent.subscription_details and legacy subscription", () => {
    expect(
      extractStripeInvoiceSubscriptionId({
        id: "in_clover",
        parent: {
          type: "subscription_details",
          subscription_details: { subscription: "sub_clover_123" },
        },
      }),
    ).toBe("sub_clover_123");

    expect(
      extractStripeInvoiceSubscriptionId({
        id: "in_clover_expanded",
        parent: {
          type: "subscription_details",
          subscription_details: { subscription: { id: "sub_expanded_456" } },
        },
      }),
    ).toBe("sub_expanded_456");

    expect(
      extractStripeInvoiceSubscriptionId({
        id: "in_legacy",
        subscription: "sub_legacy_789",
      }),
    ).toBe("sub_legacy_789");

    expect(
      extractStripeInvoiceSubscriptionId({
        id: "in_manual",
        parent: null,
      }),
    ).toBeNull();
  });

  test("extractStripePromotionCodeCoupon reads 2025-09-30.clover promotion.coupon and legacy coupon", () => {
    expect(
      extractStripePromotionCodeCoupon({
        id: "promo_clover",
        promotion: { type: "coupon", coupon: "SAVE20" },
      }),
    ).toBe("SAVE20");

    const expanded = { id: "SAVE25", percent_off: 25, valid: true };
    expect(
      extractStripePromotionCodeCoupon({
        id: "promo_clover_expanded",
        promotion: { type: "coupon", coupon: expanded },
      }),
    ).toEqual(expanded);

    expect(
      extractStripePromotionCodeCoupon({
        id: "promo_legacy",
        coupon: "LEGACY10",
      }),
    ).toBe("LEGACY10");

    expect(extractStripePromotionCodeCoupon({ id: "promo_none" })).toBeNull();
  });

  test("stripeApiCall pins Stripe-Version and reuses one Idempotency-Key across POST retries", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key";
    const observedHeaders: Array<Record<string, string>> = [];
    let attempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string | URL, options?: RequestInit) => {
        attempt += 1;
        observedHeaders.push({
          ...((options?.headers as Record<string, string>) ?? {}),
        });
        if (attempt === 1) {
          return {
            ok: false,
            status: 500,
            text: async () => "temporary server error",
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ id: "in_retried_123" }),
        } as Response;
      }),
    );

    const result = await stripeApiCall("invoices", {
      method: "POST",
      body: new URLSearchParams({ customer: "cus_123" }),
    });

    expect(result.id).toBe("in_retried_123");
    expect(observedHeaders).toHaveLength(2);
    expect(observedHeaders[0]["Stripe-Version"]).toBe(STRIPE_API_VERSION);
    expect(observedHeaders[1]["Stripe-Version"]).toBe(STRIPE_API_VERSION);
    expect(observedHeaders[0]["Idempotency-Key"]).toBeTruthy();
    expect(observedHeaders[1]["Idempotency-Key"]).toBe(
      observedHeaders[0]["Idempotency-Key"],
    );
  });
});
