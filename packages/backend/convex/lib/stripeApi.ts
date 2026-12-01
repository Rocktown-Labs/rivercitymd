const STRIPE_API_MAX_ATTEMPTS = 3;
const STRIPE_API_RETRY_DELAYS_MS = [250, 750] as const;

export const STRIPE_API_VERSION = "2025-09-30.clover";

export function getStripeSecretKey(): string {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) {
    throw new Error(
      "STRIPE_SECRET_KEY environment variable is not set. Please set it in your Convex environment.",
    );
  }
  return stripeSecretKey;
}

function resolveStripeObjectId(raw: unknown): string | null {
  if (typeof raw === "string" && raw.trim()) {
    return raw;
  }
  if (raw && typeof raw === "object" && "id" in raw) {
    const id = (raw as { id?: unknown }).id;
    if (typeof id === "string" && id.trim()) {
      return id;
    }
  }
  return null;
}

/**
 * Extracts the subscription ID from a Stripe Invoice across both modern
 * (2025-03-31.basil / 2025-09-30.clover+ `parent.subscription_details.subscription`)
 * and legacy (`subscription`) payloads.
 */
export function extractStripeInvoiceSubscriptionId(
  invoice: unknown,
): string | null {
  if (!invoice || typeof invoice !== "object") {
    return null;
  }
  const record = invoice as {
    subscription?: unknown;
    parent?: {
      subscription_details?: {
        subscription?: unknown;
      } | null;
    } | null;
  };
  return (
    resolveStripeObjectId(record.parent?.subscription_details?.subscription) ??
    resolveStripeObjectId(record.subscription)
  );
}

/**
 * Extracts the coupon reference (ID string or expanded coupon object) from a
 * Stripe Promotion Code across both 2025-09-30.clover+ (`promotion.coupon`)
 * and legacy (`coupon`) payloads.
 */
export function extractStripePromotionCodeCoupon(
  promo: unknown,
): string | Record<string, unknown> | null {
  if (!promo || typeof promo !== "object") {
    return null;
  }
  const record = promo as {
    coupon?: unknown;
    promotion?: {
      type?: unknown;
      coupon?: unknown;
    } | null;
  };
  const candidate =
    record.promotion &&
    (record.promotion.type === undefined || record.promotion.type === "coupon") &&
    record.promotion.coupon != null
      ? record.promotion.coupon
      : record.coupon;

  if (typeof candidate === "string" && candidate.trim()) {
    return candidate;
  }
  if (candidate && typeof candidate === "object") {
    return candidate as Record<string, unknown>;
  }
  return null;
}

function normalizeHeaders(headers?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) {
    return result;
  }
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      result[key] = value;
    }
    return result;
  }
  return { ...headers };
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

export async function stripeApiCall(
  endpoint: string,
  options: RequestInit = {},
) {
  const stripeSecretKey = getStripeSecretKey();
  const url = `https://api.stripe.com/v1/${endpoint}`;
  let lastError: Error | null = null;

  const method = (options.method ?? "GET").toUpperCase();
  const callerHeaders = normalizeHeaders(options.headers);
  const requestHeaders: Record<string, string> = {
    Authorization: `Bearer ${stripeSecretKey}`,
    "Content-Type": "application/x-www-form-urlencoded",
    "Stripe-Version": STRIPE_API_VERSION,
    ...callerHeaders,
  };
  if (
    method === "POST" &&
    !hasHeader(callerHeaders, "Idempotency-Key") &&
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    requestHeaders["Idempotency-Key"] = crypto.randomUUID();
  }

  for (let attempt = 1; attempt <= STRIPE_API_MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: requestHeaders,
      });

      if (!response.ok) {
        const error = await response.text();
        let stripeMessage = error;
        try {
          const parsed = JSON.parse(error);
          stripeMessage = parsed?.error?.message || error;
        } catch {
          // Keep the raw Stripe body when it is not JSON.
        }
        const shouldRetry = response.status === 429 || response.status >= 500;
        const stripeError = new Error(
          `Stripe API error: ${response.status} ${stripeMessage}`,
        );

        if (!shouldRetry || attempt === STRIPE_API_MAX_ATTEMPTS) {
          throw stripeError;
        }

        lastError = stripeError;
      } else {
        return response.json();
      }
    } catch (error) {
      const stripeError =
        error instanceof Error ? error : new Error(String(error));

      if (
        !isTransientStripeConnectionError(stripeError) ||
        attempt === STRIPE_API_MAX_ATTEMPTS
      ) {
        throw stripeError;
      }

      lastError = stripeError;
    }

    await delay(STRIPE_API_RETRY_DELAYS_MS[attempt - 1] ?? 1_500);
  }

  throw lastError ?? new Error("Stripe API request failed");
}

function isTransientStripeConnectionError(error: Error) {
  const message = error.message.toLowerCase();
  return (
    message.includes("tunnel error") ||
    message.includes("client error (connect)") ||
    message.includes("fetch failed") ||
    message.includes("networkerror") ||
    message.includes("timeout") ||
    message.includes("temporar") ||
    message.includes("econnreset") ||
    message.includes("enotfound")
  );
}

export function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
