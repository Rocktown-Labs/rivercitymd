import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { stripeApiCall } from "./lib/stripeApi";

const DEFAULT_MAX_ITEMS = 500;
const HARD_MAX_ITEMS = 2000;
const PAGE_LIMIT = 100;

const pendingItemSummaryValidator = v.object({
  id: v.string(),
  amountCents: v.number(),
  currency: v.string(),
  description: v.optional(v.string()),
  created: v.number(),
  deleted: v.boolean(),
});

const customerAuditValidator = v.object({
  customerId: v.string(),
  itemCount: v.number(),
  netAmountCents: v.number(),
  items: v.array(pendingItemSummaryValidator),
});

const skippedItemValidator = v.object({
  id: v.string(),
  customerId: v.optional(v.string()),
  amountCents: v.number(),
  reason: v.string(),
});

const cleanupErrorValidator = v.object({
  id: v.string(),
  customerId: v.string(),
  message: v.string(),
});

const resultValidator = v.object({
  applied: v.boolean(),
  hasMore: v.boolean(),
  scannedCount: v.number(),
  eligibleCount: v.number(),
  deletedCount: v.number(),
  skippedCount: v.number(),
  failedCount: v.number(),
  totalNetAmountCents: v.number(),
  customers: v.array(customerAuditValidator),
  skippedItems: v.array(skippedItemValidator),
  errors: v.array(cleanupErrorValidator),
});

type StripeInvoiceItem = {
  id?: unknown;
  customer?: unknown;
  invoice?: unknown;
  subscription?: unknown;
  subscription_item?: unknown;
  parent?: unknown;
  proration?: unknown;
  deleted?: unknown;
  amount?: unknown;
  currency?: unknown;
  description?: unknown;
  created?: unknown;
};

type CustomerBucket = {
  customerId: string;
  itemCount: number;
  netAmountCents: number;
  items: Array<{
    id: string;
    amountCents: number;
    currency: string;
    description?: string;
    created: number;
    deleted: boolean;
  }>;
};

function resolveCustomerId(raw: unknown): string | undefined {
  if (typeof raw === "string" && raw.trim()) return raw;
  if (raw && typeof raw === "object" && "id" in raw) {
    const id = (raw as { id?: unknown }).id;
    if (typeof id === "string" && id.trim()) return id;
  }
  return undefined;
}

function hasBasilSubscriptionParent(parent: unknown): boolean {
  if (!parent || typeof parent !== "object") return false;
  const record = parent as {
    type?: unknown;
    subscription_details?: unknown;
  };
  if (record.type === "subscription_details") return true;
  if (record.subscription_details && typeof record.subscription_details === "object") {
    const details = record.subscription_details as {
      subscription?: unknown;
      subscription_item?: unknown;
    };
    if (details.subscription != null || details.subscription_item != null) {
      return true;
    }
  }
  return false;
}

function getSkipReason(item: StripeInvoiceItem): string | null {
  if (typeof item.id !== "string" || !item.id.startsWith("ii_")) {
    return "Invalid Stripe invoice item ID";
  }
  if (!resolveCustomerId(item.customer)) {
    return "Missing Stripe customer ID";
  }
  if (item.deleted === true) {
    return "Already deleted";
  }
  if (item.invoice != null) {
    return "Already attached to an invoice";
  }
  if (
    item.subscription != null ||
    item.subscription_item != null ||
    hasBasilSubscriptionParent(item.parent)
  ) {
    return "Linked to a subscription";
  }
  if (item.proration === true) {
    return "Subscription proration item";
  }
  return null;
}

/**
 * Audits (and optionally deletes) orphaned pending Stripe invoice items left
 * behind when invoices were created without attaching items directly to a draft
 * invoice. Defaults to dry-run (`apply: false`).
 *
 * Safety invariants:
 * - Only inspects `pending=true` invoice items.
 * - Never deletes any item attached to an invoice, linked to a subscription, or
 *   marked as a proration.
 */
export const auditAndCleanupPendingItems = internalAction({
  args: {
    apply: v.optional(v.boolean()),
    customerId: v.optional(v.string()),
    maxItems: v.optional(v.number()),
  },
  returns: resultValidator,
  handler: async (_ctx, args) => {
    const apply = args.apply ?? false;
    const requestedMax = args.maxItems ?? DEFAULT_MAX_ITEMS;
    if (!Number.isInteger(requestedMax) || requestedMax < 1 || requestedMax > HARD_MAX_ITEMS) {
      throw new Error(`maxItems must be an integer between 1 and ${HARD_MAX_ITEMS}`);
    }
    const customerFilter = args.customerId?.trim() || undefined;
    if (customerFilter && !customerFilter.startsWith("cus_")) {
      throw new Error("customerId must be a valid Stripe customer ID (cus_...)");
    }

    const scanned: StripeInvoiceItem[] = [];
    let startingAfter: string | undefined;
    let hasMore = false;

    while (scanned.length < requestedMax) {
      const remaining = requestedMax - scanned.length;
      const limit = Math.min(PAGE_LIMIT, remaining);
      const query = new URLSearchParams({
        pending: "true",
        limit: String(limit),
      });
      if (customerFilter) {
        query.set("customer", customerFilter);
      }
      if (startingAfter) {
        query.set("starting_after", startingAfter);
      }

      const page = await stripeApiCall(`invoiceitems?${query.toString()}`, {
        method: "GET",
      });
      const items: StripeInvoiceItem[] = Array.isArray(page?.data) ? page.data : [];
      if (items.length === 0) {
        hasMore = false;
        break;
      }

      scanned.push(...items);
      hasMore = Boolean(page?.has_more);
      const lastId = items[items.length - 1]?.id;
      if (!hasMore || typeof lastId !== "string" || !lastId) {
        break;
      }
      startingAfter = lastId;
    }

    const byCustomer = new Map<string, CustomerBucket>();
    const skippedItems: Array<{
      id: string;
      customerId?: string;
      amountCents: number;
      reason: string;
    }> = [];
    const errors: Array<{
      id: string;
      customerId: string;
      message: string;
    }> = [];

    let eligibleCount = 0;
    let deletedCount = 0;
    let totalNetAmountCents = 0;

    for (const item of scanned) {
      const amountCents = typeof item.amount === "number" ? item.amount : 0;
      const customerId = resolveCustomerId(item.customer);
      const skipReason = getSkipReason(item);
      if (skipReason || !customerId || typeof item.id !== "string") {
        skippedItems.push({
          id: typeof item.id === "string" ? item.id : "unknown",
          ...(customerId ? { customerId } : {}),
          amountCents,
          reason: skipReason ?? "Invalid invoice item",
        });
        continue;
      }

      eligibleCount += 1;
      totalNetAmountCents += amountCents;

      let deleted = false;
      if (apply) {
        try {
          await stripeApiCall(`invoiceitems/${encodeURIComponent(item.id)}`, {
            method: "DELETE",
          });
          deleted = true;
          deletedCount += 1;
        } catch (error) {
          errors.push({
            id: item.id,
            customerId,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }

      const bucket = byCustomer.get(customerId) ?? {
        customerId,
        itemCount: 0,
        netAmountCents: 0,
        items: [],
      };
      bucket.itemCount += 1;
      bucket.netAmountCents += amountCents;
      bucket.items.push({
        id: item.id,
        amountCents,
        currency: typeof item.currency === "string" ? item.currency : "usd",
        ...(typeof item.description === "string" && item.description
          ? { description: item.description }
          : {}),
        created: typeof item.created === "number" ? item.created : 0,
        deleted,
      });
      byCustomer.set(customerId, bucket);
    }

    const customers = Array.from(byCustomer.values()).sort(
      (a, b) => b.netAmountCents - a.netAmountCents,
    );

    return {
      applied: apply,
      hasMore,
      scannedCount: scanned.length,
      eligibleCount,
      deletedCount,
      skippedCount: skippedItems.length,
      failedCount: errors.length,
      totalNetAmountCents,
      customers,
      skippedItems,
      errors,
    };
  },
});
