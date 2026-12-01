import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "./schema";
import { internal } from "./_generated/api";
import { modules, stripeFetchMock } from "./test.setup";

afterEach(() => vi.stubGlobal("fetch", vi.fn(stripeFetchMock)));

test("dry-run audits pending invoice items across pages without deleting anything", async () => {
  const t = convexTest(schema, modules);
  const requestedUrls: string[] = [];
  const deleteCalls: string[] = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) => {
      requestedUrls.push(url);
      if (options?.method === "DELETE") {
        deleteCalls.push(url);
        return Response.json({ deleted: true });
      }
      const parsed = new URL(url);
      expect(parsed.pathname).toBe("/v1/invoiceitems");
      expect(parsed.searchParams.get("pending")).toBe("true");

      if (!parsed.searchParams.get("starting_after")) {
        return Response.json({
          has_more: true,
          data: [
            {
              id: "ii_1",
              customer: "cus_randy",
              invoice: null,
              subscription: null,
              proration: false,
              amount: 15000,
              currency: "usd",
              description: "Decontamination Wash",
              created: 1781549370,
            },
            {
              id: "ii_2",
              customer: "cus_randy",
              invoice: null,
              subscription: null,
              proration: false,
              amount: -5000,
              currency: "usd",
              description: "Deposit payment (INV-0075)",
              created: 1781549371,
            },
          ],
        });
      }

      return Response.json({
        has_more: false,
        data: [
          {
            id: "ii_3",
            customer: "cus_other",
            invoice: null,
            subscription: null,
            proration: false,
            amount: 20000,
            currency: "usd",
            description: "Full Detail",
            created: 1782000000,
          },
          {
            id: "ii_sub_skip",
            customer: "cus_other",
            invoice: null,
            subscription: "sub_123",
            proration: false,
            amount: 14500,
            currency: "usd",
            description: "Subscription item",
            created: 1782000001,
          },
          {
            id: "ii_proration_skip",
            customer: "cus_other",
            invoice: null,
            subscription: null,
            proration: true,
            amount: 2500,
            currency: "usd",
            description: "Proration",
            created: 1782000002,
          },
          {
            id: "ii_attached_skip",
            customer: "cus_other",
            invoice: "in_existing",
            subscription: null,
            proration: false,
            amount: 9000,
            currency: "usd",
            description: "Attached",
            created: 1782000003,
          },
        ],
      });
    }),
  );

  const result = await t.action(
    internal.stripePendingItemCleanup.auditAndCleanupPendingItems,
    {},
  );

  expect(result.applied).toBe(false);
  expect(result.hasMore).toBe(false);
  expect(result.scannedCount).toBe(6);
  expect(result.eligibleCount).toBe(3);
  expect(result.deletedCount).toBe(0);
  expect(result.skippedCount).toBe(3);
  expect(result.failedCount).toBe(0);
  expect(result.totalNetAmountCents).toBe(30000);
  expect(deleteCalls).toHaveLength(0);
  expect(requestedUrls).toHaveLength(2);
  expect(requestedUrls[1]).toContain("starting_after=ii_2");

  expect(result.customers).toEqual([
    {
      customerId: "cus_other",
      itemCount: 1,
      netAmountCents: 20000,
      items: [
        {
          id: "ii_3",
          amountCents: 20000,
          currency: "usd",
          description: "Full Detail",
          created: 1782000000,
          deleted: false,
        },
      ],
    },
    {
      customerId: "cus_randy",
      itemCount: 2,
      netAmountCents: 10000,
      items: [
        {
          id: "ii_1",
          amountCents: 15000,
          currency: "usd",
          description: "Decontamination Wash",
          created: 1781549370,
          deleted: false,
        },
        {
          id: "ii_2",
          amountCents: -5000,
          currency: "usd",
          description: "Deposit payment (INV-0075)",
          created: 1781549371,
          deleted: false,
        },
      ],
    },
  ]);

  expect(result.skippedItems.map((s) => [s.id, s.reason])).toEqual([
    ["ii_sub_skip", "Linked to a subscription"],
    ["ii_proration_skip", "Subscription proration item"],
    ["ii_attached_skip", "Already attached to an invoice"],
  ]);
});

test("apply mode deletes only eligible pending items and reports individual delete errors", async () => {
  const t = convexTest(schema, modules);
  const deletedPaths: string[] = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, options?: RequestInit) => {
      const parsed = new URL(url);
      if (options?.method === "DELETE") {
        deletedPaths.push(parsed.pathname);
        if (parsed.pathname === "/v1/invoiceitems/ii_fail") {
          return new Response(
            JSON.stringify({ error: { message: "Cannot delete item" } }),
            { status: 400 },
          );
        }
        return Response.json({ id: parsed.pathname.split("/").pop(), deleted: true });
      }
      expect(parsed.searchParams.get("customer")).toBe("cus_target");
      return Response.json({
        has_more: false,
        data: [
          {
            id: "ii_ok",
            customer: "cus_target",
            invoice: null,
            subscription: null,
            proration: false,
            amount: 12000,
            currency: "usd",
            description: "Orphaned service",
            created: 1786383200,
          },
          {
            id: "ii_fail",
            customer: "cus_target",
            invoice: null,
            subscription: null,
            proration: false,
            amount: -5000,
            currency: "usd",
            description: "Orphaned deposit",
            created: 1786383201,
          },
          {
            id: "ii_keep_sub",
            customer: "cus_target",
            invoice: null,
            subscription: "sub_active",
            proration: false,
            amount: 14500,
            currency: "usd",
            description: "Active sub item",
            created: 1786383202,
          },
          {
            id: "ii_keep_basil_sub",
            customer: "cus_target",
            invoice: null,
            parent: {
              type: "subscription_details",
              subscription_details: {
                subscription: "sub_basil_active",
                subscription_item: "si_basil_active",
              },
            },
            proration: false,
            amount: 14500,
            currency: "usd",
            description: "Basil+ subscription item",
            created: 1786383203,
          },
        ],
      });
    }),
  );

  const result = await t.action(
    internal.stripePendingItemCleanup.auditAndCleanupPendingItems,
    {
      apply: true,
      customerId: "cus_target",
    },
  );

  expect(result.applied).toBe(true);
  expect(result.eligibleCount).toBe(2);
  expect(result.deletedCount).toBe(1);
  expect(result.skippedCount).toBe(2);
  expect(result.failedCount).toBe(1);
  expect(deletedPaths).toEqual([
    "/v1/invoiceitems/ii_ok",
    "/v1/invoiceitems/ii_fail",
  ]);
  expect(result.skippedItems.map((s) => s.id)).toEqual([
    "ii_keep_sub",
    "ii_keep_basil_sub",
  ]);
  expect(result.errors).toEqual([
    {
      id: "ii_fail",
      customerId: "cus_target",
      message: "Stripe API error: 400 Cannot delete item",
    },
  ]);
});

test("rejects invalid customerId and out-of-range maxItems", async () => {
  const t = convexTest(schema, modules);
  await expect(
    t.action(internal.stripePendingItemCleanup.auditAndCleanupPendingItems, {
      customerId: "not_a_customer",
    }),
  ).rejects.toThrow(/valid Stripe customer ID/);

  await expect(
    t.action(internal.stripePendingItemCleanup.auditAndCleanupPendingItems, {
      maxItems: 0,
    }),
  ).rejects.toThrow(/maxItems/);
});
