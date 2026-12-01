import { convexTest } from "convex-test";
import { expect, test, describe, vi, beforeEach, beforeAll } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules, stripeFetchMock } from "./test.setup";
import { seedBookingSetup } from "./testUtils/bookingSetup";

async function expectConvexErrorCode(
  promise: Promise<unknown>,
  expectedCode: string,
) {
  try {
    await promise;
    throw new Error("Expected mutation to throw");
  } catch (error: any) {
    const errorCode = error?.data?.code ?? String(error?.message ?? "");
    expect(String(errorCode)).toContain(expectedCode);
  }
}

describe("payments", () => {
  beforeAll(() => {
    // Mock Stripe environment variables before any imports that check them
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_mock_secret";
  });

  beforeEach(() => {
    vi.clearAllMocks();
    // Ensure env vars are set for each test
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_mock_secret";
    vi.stubGlobal("fetch", vi.fn(stripeFetchMock));
  });

  // Helper function to create test user with Stripe customer
  async function createTestUser(t: any, withStripeCustomer = false) {
    const userId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Test User",
        email: "test@example.com",
        phone: "555-1234",
        role: "client",
        timesServiced: 0,
        totalSpent: 0,
        status: "active",
        stripeCustomerId: withStripeCustomer ? "cus_test_123" : undefined,
      });
    });
    await t.run(async (ctx: any) => {
      await ctx.db.patch(userId, { clerkUserId: userId });
    });
    return userId;
  }

  // Helper function to create test appointment and invoice
  async function createTestAppointmentWithInvoice(
    t: any,
    userId: any,
    adminId: any,
  ) {
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: true,
    });

    const categoryId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("serviceCategories", {
        name: "Test Category",
        type: "standard",
      });
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Test Service",
        description: "Test service description",
        basePrice: 100,
        stripePriceIds: [
          "price_test_small",
          "price_test_medium",
          "price_test_large",
        ],
        duration: 60,
        categoryId,
        isActive: true,
      });
    });

    const vehicleId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("vehicles", {
        userId,
        year: 2020,
        make: "Toyota",
        model: "Camry",
        color: "Blue",
      });
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const { appointmentId, invoiceId } = await asAdmin.mutation(
      api.appointments.create,
      {
        userId,
        vehicleIds: [vehicleId],
        serviceIds: [serviceId],
        scheduledDate: "2024-12-01",
        scheduledTime: "10:00",
        street: "123 Main St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
    );

    // Wait for scheduled functions to complete (may fail due to Stripe key in test env)
    try {
      await t.finishInProgressScheduledFunctions();
    } catch (error: any) {
      // Ignore Stripe key errors from scheduled functions in tests
      // These are expected since we're not using real Stripe keys
      if (!error?.message?.includes("STRIPE_SECRET_KEY")) {
        throw error;
      }
    }

    return { appointmentId, invoiceId, serviceId };
  }

  async function createTestBookingDraft(t: any, userId: any) {
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: true,
    });

    const categoryId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("serviceCategories", {
        name: "Draft Category",
        type: "standard",
      });
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Draft Service",
        description: "Draft service description",
        basePrice: 100,
        stripePriceIds: [
          "price_test_small",
          "price_test_medium",
          "price_test_large",
        ],
        duration: 60,
        categoryId,
        isActive: true,
      });
    });

    const vehicleId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("vehicles", {
        userId,
        year: 2020,
        make: "Toyota",
        model: "Camry",
        color: "Blue",
        size: "medium",
      });
    });

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });

    return await asUser.action(api.bookingDrafts.createOrUpdate, {
      name: "Test User",
      email: "test@example.com",
      phone: "555-1234",
      smsOptIn: true,
      address: {
        street: "123 Main St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      existingVehicleIds: [vehicleId],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-01",
      scheduledTime: "10:00",
      paymentOption: "deposit",
    });
  }

  test("create deposit checkout session", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Wait for scheduled functions to complete
    await t.finishInProgressScheduledFunctions();

    // Mock Stripe API response
    const mockStripeResponse = {
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return {
          ok: true,
          json: async () => mockStripeResponse,
        } as Response;
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const result = await asUser.action(
      api.payments.createDepositCheckoutSession,
      {
        appointmentId,
        invoiceId,
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      },
    );

    expect(result.sessionId).toBe("cs_test_123");
    expect(result.url).toBe("https://checkout.stripe.com/test");
  });

  test("create deposit checkout session requires authentication", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Try without authentication
    await expect(
      t.action(api.payments.createDepositCheckoutSession, {
        appointmentId,
        invoiceId,
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      }),
    ).rejects.toThrow("Not authenticated");
  });

  test("create deposit checkout session ensures Stripe customer exists", async () => {
    const t = convexTest(schema, modules);
    // Create user without Stripe customer ID
    const userId = await createTestUser(t, false);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Mock ensureStripeCustomer to return a customer ID
    const mockEnsureStripeCustomer = vi.fn(async () => "cus_new_123");

    // Mock Stripe API responses
    let fetchCallCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetchCallCount++;
        if (url.includes("customers")) {
          // First call: create customer
          return {
            ok: true,
            json: async () => ({ id: "cus_new_123" }),
          } as Response;
        } else if (url.includes("checkout/sessions")) {
          // Second call: create checkout session
          return {
            ok: true,
            json: async () => ({
              id: "cs_test_123",
              url: "https://checkout.stripe.com/test",
            }),
          } as Response;
        }
        return { ok: false } as Response;
      }),
    );

    // Mock the internal action call
    // Note: In a real test, we'd need to mock the internal action differently
    // For now, we'll test that the function handles missing customer ID

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });

    const result = await asUser.action(
      api.payments.createDepositCheckoutSession,
      {
        appointmentId,
        invoiceId,
        successUrl: "https://example.com/success",
        cancelUrl: "https://example.com/cancel",
      },
    );

    expect(result).toEqual({
      sessionId: "cs_test_123",
      url: "https://checkout.stripe.com/test",
    });

    const updatedUser = await t.run(async (ctx: any) => {
      return await ctx.db.get(userId);
    });
    expect(updatedUser?.stripeCustomerId).toBe(`cus_test_${userId}`);
  });

  test("guest booking flow creates a draft and returns checkout URL", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Guest Flow Service",
        description: "Guest booking service",
        basePrice: 120,
        basePriceMedium: 120,
        duration: 60,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Guest Booker",
      email: "guest-booker@example.com",
      phone: "555-3030",
      address: {
        street: "123 Guest St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [
        {
          year: 2021,
          make: "Honda",
          model: "Civic",
          size: "medium",
          color: "Black",
        },
      ],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-02",
      scheduledTime: "10:00",
    });

    let checkoutRequestBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("checkout/sessions")) {
          if (options?.body instanceof URLSearchParams) {
            checkoutRequestBody = options.body.toString();
          } else if (typeof options?.body === "string") {
            checkoutRequestBody = options.body;
          }
          return {
            ok: true,
            json: async () => ({
              id: "cs_guest_123",
              url: "https://checkout.stripe.com/guest",
            }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const checkout = await t.action(api.payments.createBookingCheckout, {
      draftId: booking.draftId,
      origin: "https://example.com",
    });

    expect(checkout.sessionId).toBe("cs_guest_123");
    expect(checkout.url).toBe("https://checkout.stripe.com/guest");

    const bodyParams = new URLSearchParams(checkoutRequestBody);
    expect(bodyParams.get("success_url")).toBe(
      `https://example.com/booking/success?token=${booking.resumeToken}`,
    );
    expect(bodyParams.get("cancel_url")).toBe(
      `https://example.com/booking/cancelled?token=${booking.resumeToken}`,
    );
  });

  test("native booking checkout uses a valid app deep link and confirms for its owner", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const booking = await createTestBookingDraft(t, userId);

    let checkoutRequestBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.endsWith("/checkout/sessions")) {
          checkoutRequestBody = String(options?.body ?? "");
          return {
            ok: true,
            json: async () => ({
              id: "cs_native_123",
              url: "https://checkout.stripe.com/native",
            }),
          } as Response;
        }
        if (urlString.endsWith("/checkout/sessions/cs_native_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "cs_native_123",
              payment_status: "paid",
              customer: "cus_test_123",
              payment_intent: "pi_native_123",
            }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const checkout = await asUser.action(api.payments.createBookingCheckout, {
      draftId: booking.draftId,
      origin: "rivercitymd://",
    });

    const bodyParams = new URLSearchParams(checkoutRequestBody);
    expect(bodyParams.get("success_url")).toBe(
      `rivercitymd://booking/success?token=${booking.resumeToken}`,
    );
    expect(bodyParams.get("cancel_url")).toBe(
      `rivercitymd://booking/cancelled?token=${booking.resumeToken}`,
    );

    const result = await asUser.action(api.payments.confirmBookingCheckout, {
      resumeToken: booking.resumeToken,
    });
    expect(result.success).toBe(true);
    expect(result.appointmentId).toBeDefined();

    const storedDraft = await t.run(async (ctx: any) => ctx.db.get(booking.draftId));
    expect(storedDraft?.status).toBe("converted");
  });

  test("native booking checkout confirmation rejects another account", async () => {
    const t = convexTest(schema, modules);
    const ownerId = await createTestUser(t, true);
    const otherUserId = await createTestUser(t, true);
    const booking = await createTestBookingDraft(t, ownerId);

    const asOtherUser = t.withIdentity({
      subject: otherUserId,
      email: "other@example.com",
    });

    await expect(
      asOtherUser.action(api.payments.confirmBookingCheckout, {
        resumeToken: booking.resumeToken,
      }),
    ).rejects.toThrow("access to this booking");
  });

  test("booking draft includes the tiered geodesic travel fee", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });
    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Long Distance Service",
        description: "Service with travel fee",
        basePrice: 120,
        basePriceMedium: 120,
        duration: 120,
        serviceType: "standard",
        isActive: true,
      });
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        if (String(url).includes("/geocode/forward")) {
          return Response.json({
            addresses: [{ latitude: 35.752258, longitude: -92.329768 }],
          });
        }
        return stripeFetchMock(url, options);
      }),
    );

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Far Away Booker",
      email: "far-away@example.com",
      phone: "555-3030",
      address: {
        street: "100 Far Away Rd",
        city: "Somewhere",
        state: "AR",
        zip: "72000",
      },
      vehicles: [{ year: 2021, make: "Honda", model: "Civic", size: "medium" }],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-02",
      scheduledTime: "10:00",
    });
    const draft = await t.run(async (ctx: any) => await ctx.db.get(booking.draftId));

    expect(booking.travelDistanceMiles).toBeGreaterThan(68);
    expect(booking.travelDistanceMiles).toBeLessThan(70);
    expect(booking.travelFee).toBe(88.2);
    expect(draft?.totalPrice).toBeCloseTo(208.2, 2);
    expect(draft?.duration).toBe(180);
    expect(draft?.travelFee).toBe(88.2);
    expect(draft?.travelDistanceMiles).toBeGreaterThan(68);
    expect(draft?.travelDistanceMiles).toBeLessThan(70);
    expect(draft?.priceSnapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemType: "travel_fee",
          unitPrice: 88.2,
          totalPrice: 88.2,
        }),
      ]),
    );
  });

  test("booking draft uses default pet fee when no setting exists", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Default Pet Fee Service",
        description: "Service with default pet fee",
        basePrice: 120,
        basePriceMedium: 120,
        duration: 120,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Guest Booker",
      email: "pet-default@example.com",
      phone: "555-3030",
      address: {
        street: "123 Guest St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [
        {
          year: 2021,
          make: "Honda",
          model: "Civic",
          size: "medium",
          hasPet: true,
        },
      ],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-02",
      scheduledTime: "10:00",
    });

    const draft = await t.run(async (ctx: any) => {
      return await ctx.db.get(booking.draftId);
    });

    expect(draft).toMatchObject({
      totalPrice: 170,
      duration: 150,
      depositAmount: 50,
      remainingBalance: 120,
    });
    expect(draft?.priceSnapshot).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemType: "pet_fee",
          serviceName: "Pet fee - Medium vehicle",
          quantity: 1,
          unitPrice: 50,
          totalPrice: 50,
        }),
      ]),
    );
  });

  test("booking draft rejects pet-fee slots when added time overlaps a later appointment", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });

    const { adminId, occupantId, serviceId, occupantVehicleId } = await t.run(
      async (ctx: any) => {
        const adminId = await ctx.db.insert("users", {
          name: "Admin",
          email: "admin-pet-overlap@example.com",
          role: "admin",
        });
        const occupantId = await ctx.db.insert("users", {
          name: "Existing Customer",
          email: "occupant-pet-overlap@example.com",
          role: "client",
          timesServiced: 0,
          totalSpent: 0,
          status: "active",
        });
        const serviceId = await ctx.db.insert("services", {
          name: "Interior Detail",
          description: "Interior detail with pet fee overlap test",
          basePrice: 120,
          basePriceMedium: 120,
          duration: 120,
          serviceType: "standard",
          isActive: true,
        });
        const occupantVehicleId = await ctx.db.insert("vehicles", {
          userId: occupantId,
          year: 2020,
          make: "Toyota",
          model: "Camry",
          size: "medium",
        });

        return { adminId, occupantId, serviceId, occupantVehicleId };
      },
    );

    await t.run(async (ctx: any) => {
      await ctx.db.insert("appointments", {
        userId: occupantId,
        vehicleIds: [occupantVehicleId],
        serviceIds: [serviceId],
        scheduledDate: "2024-12-02",
        scheduledTime: "11:45",
        duration: 120,
        location: {
          street: "123 Main St",
          city: "Springfield",
          state: "IL",
          zip: "62701",
        },
        status: "confirmed",
        totalPrice: 120,
        createdBy: adminId,
      });
    });

    await expectConvexErrorCode(
      t.action(api.bookingDrafts.createOrUpdate, {
        name: "Guest Booker",
        email: "pet-overlap@example.com",
        phone: "555-4040",
        address: {
          street: "123 Guest St",
          city: "Springfield",
          state: "IL",
          zip: "62701",
        },
        vehicles: [
          {
            year: 2021,
            make: "Honda",
            model: "Civic",
            size: "medium",
            hasPet: true,
          },
        ],
        serviceIds: [serviceId],
        scheduledDate: "2024-12-02",
        scheduledTime: "09:30",
      }),
      "TIME_SLOT_UNAVAILABLE",
    );
  });

  test("resume checkout recomputes stale draft duration before validating availability", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });

    const resumeToken = "stale-duration-token";
    await t.run(async (ctx: any) => {
      const adminId = await ctx.db.insert("users", {
        name: "Admin",
        email: "admin-stale-draft@example.com",
        role: "admin",
      });
      const occupantId = await ctx.db.insert("users", {
        name: "Existing Customer",
        email: "occupant-stale-draft@example.com",
        role: "client",
        timesServiced: 0,
        totalSpent: 0,
        status: "active",
      });
      const serviceId = await ctx.db.insert("services", {
        name: "Interior Detail",
        description: "Interior detail with stale draft duration",
        basePrice: 120,
        basePriceMedium: 120,
        duration: 120,
        serviceType: "standard",
        isActive: true,
      });
      const occupantVehicleId = await ctx.db.insert("vehicles", {
        userId: occupantId,
        year: 2020,
        make: "Toyota",
        model: "Camry",
        size: "medium",
      });

      await ctx.db.insert("appointments", {
        userId: occupantId,
        vehicleIds: [occupantVehicleId],
        serviceIds: [serviceId],
        scheduledDate: "2024-12-02",
        scheduledTime: "11:45",
        duration: 120,
        location: {
          street: "123 Main St",
          city: "Springfield",
          state: "IL",
          zip: "62701",
        },
        status: "confirmed",
        totalPrice: 120,
        createdBy: adminId,
      });

      await ctx.db.insert("bookingDrafts", {
        customerName: "Guest Booker",
        customerEmail: "stale-draft@example.com",
        customerPhone: "555-5050",
        address: {
          street: "123 Guest St",
          city: "Springfield",
          state: "IL",
          zip: "62701",
        },
        existingVehicleIds: [],
        draftVehicles: [
          {
            year: 2021,
            make: "Honda",
            model: "Civic",
            size: "medium",
            hasPet: true,
          },
        ],
        serviceIds: [serviceId],
        scheduledDate: "2024-12-02",
        scheduledTime: "09:30",
        duration: 120,
        vehicleCount: 1,
        vehicleSize: "medium",
        totalPrice: 170,
        depositAmount: 50,
        remainingBalance: 120,
        paymentOption: "deposit",
        priceSnapshot: [
          {
            itemType: "service",
            serviceId,
            serviceName: "Interior Detail",
            quantity: 1,
            unitPrice: 120,
            totalPrice: 120,
          },
        ],
        status: "draft",
        resumeToken,
        lastActivityAt: Date.now(),
      });
    });

    const result = await t.action(api.payments.resumeBookingDraftCheckout, {
      token: resumeToken,
      origin: "https://example.com",
    });

    expect(result.status).toBe("requires_new_time");
  });

  test("inactive pet fee does not add booking draft scheduling time", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: false,
    });

    const serviceId = await t.run(async (ctx: any) => {
      await ctx.db.insert("petFeeSettings", {
        basePriceSmall: 25,
        basePriceMedium: 50,
        basePriceLarge: 75,
        timeAddMinutes: 30,
        isActive: false,
      });
      return await ctx.db.insert("services", {
        name: "Inactive Pet Fee Service",
        description: "Service with inactive pet fee",
        basePrice: 120,
        basePriceMedium: 120,
        duration: 120,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Guest Booker",
      email: "inactive-pet@example.com",
      phone: "555-6060",
      address: {
        street: "123 Guest St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [
        {
          year: 2021,
          make: "Honda",
          model: "Civic",
          size: "medium",
          hasPet: true,
        },
      ],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-02",
      scheduledTime: "09:30",
    });

    const draft = await t.run(async (ctx: any) => {
      return await ctx.db.get(booking.draftId);
    });

    expect(draft).toMatchObject({
      totalPrice: 120,
      duration: 120,
    });
    expect(draft?.priceSnapshot.some((item: any) => item.itemType === "pet_fee")).toBe(
      false,
    );
  });

  test("pet fee settings clamp extra scheduling minutes to a non-negative integer", async () => {
    const t = convexTest(schema, modules);

    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin-pet-settings@example.com",
        role: "admin",
      });
    });
    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin-pet-settings@example.com",
    });

    await asAdmin.mutation(api.petFeeSettings.upsert, {
      basePriceSmall: 25,
      basePriceMedium: 50,
      basePriceLarge: 75,
      timeAddMinutes: -10.8,
      isActive: true,
    });

    const settings = await t.query(api.petFeeSettings.get, {});
    expect(settings.timeAddMinutes).toBe(0);
  });

  test("checkout conversion preserves mixed-size pet fee invoice items", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: true,
    });

    const serviceId = await t.run(async (ctx: any) => {
      await ctx.db.insert("petFeeSettings", {
        basePriceSmall: 20,
        basePriceMedium: 50,
        basePriceLarge: 80,
        isActive: true,
      });
      return await ctx.db.insert("services", {
        name: "Mixed Pet Fee Service",
        description: "Service with mixed pet fees",
        basePrice: 100,
        basePriceSmall: 100,
        basePriceMedium: 100,
        basePriceLarge: 100,
        duration: 60,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Mixed Pet Booker",
      email: "mixed-pet@example.com",
      phone: "555-4040",
      address: {
        street: "456 Guest St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [
        {
          year: 2020,
          make: "Toyota",
          model: "Corolla",
          size: "small",
          hasPet: true,
        },
        {
          year: 2023,
          make: "Ford",
          model: "F-150",
          size: "large",
          hasPet: true,
        },
      ],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-02",
      scheduledTime: "10:00",
    });

    const converted = await t.mutation(internal.bookingDrafts.convertSuccessfulCheckout, {
      draftId: booking.draftId,
      stripeCustomerId: "cus_pet_fee",
      paymentIntentId: "pi_pet_fee",
    });

    const result = await t.run(async (ctx: any) => {
      const appointment = converted
        ? await ctx.db.get(converted.appointmentId)
        : null;
      const invoice = converted
        ? await ctx.db.get(converted.invoiceId)
        : null;
      return { appointment, invoice };
    });

    expect(converted?.total).toBe(300);
    expect(result.appointment?.petFeeVehicleIds).toHaveLength(2);
    expect(result.invoice?.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          itemType: "pet_fee",
          serviceName: "Pet fee - Small vehicle",
          unitPrice: 20,
          totalPrice: 20,
        }),
        expect.objectContaining({
          itemType: "pet_fee",
          serviceName: "Pet fee - Large vehicle",
          unitPrice: 80,
          totalPrice: 80,
        }),
      ]),
    );
  });

  test("handle webhook - checkout.session.completed for deposit", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Wait for scheduled functions to complete (may fail due to Stripe key, but that's ok)
    try {
      await t.finishInProgressScheduledFunctions();
    } catch (error: any) {
      // Ignore Stripe key errors from scheduled functions in tests
      if (!error?.message?.includes("STRIPE_SECRET_KEY")) {
        throw error;
      }
    }

    // Mock webhook event
    const webhookEvent = {
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_123",
          payment_status: "paid",
          amount_total: 5000, // $50 in cents
          payment_intent: "pi_deposit_test_123", // Payment intent ID from Stripe
          metadata: {
            appointmentId: appointmentId,
            invoiceId: invoiceId,
            type: "deposit",
          },
        },
      },
    };

    // Call webhook handler
    await t.action(internal.payments.handleWebhook, {
      body: JSON.stringify(webhookEvent),
      signature: "test_signature",
    });

    // Verify invoice was updated
    const invoice = (await t.run(async (ctx: any) => {
      return await ctx.db.get(invoiceId);
    })) as any;

    expect(invoice?.depositPaid).toBe(true);
    expect(invoice?.depositPaymentIntentId).toBeDefined();
  });

  test("create booking checkout retries transient Stripe tunnel errors", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });
    const booking = await createTestBookingDraft(t, userId);

    let checkoutAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("checkout/sessions")) {
          checkoutAttempts += 1;

          if (checkoutAttempts < 3) {
            throw new Error(
              "client error (Connect): tunnel error: unsuccessful",
            );
          }

          return {
            ok: true,
            json: async () => ({
              id: "cs_retry_123",
              url: "https://checkout.stripe.com/retry",
            }),
          } as Response;
        }

        return stripeFetchMock(url, options);
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const checkout = await asUser.action(api.payments.createBookingCheckout, {
      draftId: booking.draftId,
      origin: "https://example.com",
    });

    expect(checkoutAttempts).toBe(3);
    expect(checkout.sessionId).toBe("cs_retry_123");
    expect(checkout.url).toBe("https://checkout.stripe.com/retry");
  });

  test("handle webhook - payment_intent.succeeded for final payment", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Wait for scheduled functions to complete (may fail due to Stripe key, but that's ok)
    try {
      await t.finishInProgressScheduledFunctions();
    } catch (error: any) {
      // Ignore Stripe key errors from scheduled functions in tests
      if (!error?.message?.includes("STRIPE_SECRET_KEY")) {
        throw error;
      }
    }

    // Set deposit as paid first
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_123",
    });

    // Mock webhook event for final payment
    const webhookEvent = {
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: "pi_final_123",
          amount: 5000, // $50 in cents (remaining balance)
          metadata: {
            appointmentId: appointmentId,
            invoiceId: invoiceId,
            type: "final_payment",
          },
        },
      },
    };

    // Call webhook handler
    await t.action(internal.payments.handleWebhook, {
      body: JSON.stringify(webhookEvent),
      signature: "test_signature",
    });

    // Verify invoice was updated
    const invoice = (await t.run(async (ctx: any) => {
      return await ctx.db.get(invoiceId);
    })) as any;

    expect(invoice?.finalPaymentIntentId).toBe("pi_final_123");
    expect(invoice?.status).toBe("paid");
    expect(invoice?.paidDate).toBeDefined();

    // Verify user stats were updated
    const user = (await t.run(async (ctx: any) => {
      return await ctx.db.get(userId);
    })) as any;
    expect(user?.timesServiced).toBeGreaterThan(0);
    expect(user?.totalSpent).toBeGreaterThan(0);
  });

  test("handle webhook - payment_intent.succeeded is idempotent for duplicate final payment events", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_123",
    });

    const webhookEvent = {
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: "pi_final_duplicate_123",
          amount: 5000,
          metadata: {
            appointmentId,
            invoiceId,
            type: "final_payment",
          },
        },
      },
    };

    await t.action(internal.payments.handleWebhook, {
      body: JSON.stringify(webhookEvent),
      signature: "test_signature",
    });
    await t.action(internal.payments.handleWebhook, {
      body: JSON.stringify(webhookEvent),
      signature: "test_signature",
    });

    const [invoice, user] = await Promise.all([
      t.run(async (ctx: any) => ctx.db.get(invoiceId)),
      t.run(async (ctx: any) => ctx.db.get(userId)),
    ]);

    expect((invoice as any)?.status).toBe("paid");
    expect((invoice as any)?.finalPaymentIntentId).toBe("pi_final_duplicate_123");
    expect((user as any)?.timesServiced).toBe(1);
  });

  test("handle webhook - invalid event type", async () => {
    const t = convexTest(schema, modules);

    const webhookEvent = {
      type: "unknown.event.type",
      data: {
        object: {},
      },
    };

    // Should not throw, just ignore unknown event types
    await t.action(internal.payments.handleWebhook, {
      body: JSON.stringify(webhookEvent),
      signature: "test_signature",
    });
  });

  test("get payment methods", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);

    // Add a payment method
    await t.run(async (ctx: any) => {
      await ctx.db.insert("paymentMethods", {
        userId,
        stripePaymentMethodId: "pm_test_123",
        type: "card",
        last4: "4242",
        brand: "visa",
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    });

    // Mock Stripe API response
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: "pm_test_123",
                type: "card",
                card: { last4: "4242", brand: "visa" },
              },
            ],
          }),
        } as Response;
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const paymentMethods = await asUser.query(api.payments.getPaymentMethods, {
      userId,
    });

    expect(paymentMethods.length).toBeGreaterThan(0);
    expect(paymentMethods[0]).toMatchObject({
      last4: "4242",
      brand: "visa",
    });
  });

  test("add payment method action creates record and sets default", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/payment_methods/pm_new_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "pm_new_123",
              type: "card",
              card: { last4: "4242", brand: "visa" },
            }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });

    const createdId = await asUser.action(api.payments.addPaymentMethod, {
      paymentMethodId: "pm_new_123",
    });

    const stored = await t.run(async (ctx: any) => {
      return await ctx.db.get(createdId);
    });

    expect(stored?.stripePaymentMethodId).toBe("pm_new_123");
    expect(stored?.isDefault).toBe(true);
    expect(stored?.last4).toBe("4242");
  });

  test("add payment method action rejects duplicates", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);

    await t.run(async (ctx: any) => {
      await ctx.db.insert("paymentMethods", {
        userId,
        stripePaymentMethodId: "pm_dup_123",
        type: "card",
        last4: "4242",
        brand: "visa",
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/payment_methods/pm_dup_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "pm_dup_123",
              type: "card",
              card: { last4: "4242", brand: "visa" },
            }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });

    await expect(
      asUser.action(api.payments.addPaymentMethod, {
        paymentMethodId: "pm_dup_123",
      }),
    ).rejects.toThrow("Payment method already exists");
  });

  test("delete payment method action detaches from Stripe and removes db row", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);

    const paymentMethodId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("paymentMethods", {
        userId,
        stripePaymentMethodId: "pm_delete_123",
        type: "card",
        last4: "4242",
        brand: "visa",
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    });

    const detachCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (
          urlString.includes("/payment_methods/pm_delete_123/detach") &&
          options?.method === "POST"
        ) {
          detachCalls.push(urlString);
          return { ok: true, json: async () => ({ id: "pm_delete_123" }) } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });

    await asUser.action(api.payments.deletePaymentMethod, {
      paymentMethodId,
    });

    const deleted = await t.run(async (ctx: any) => {
      return await ctx.db.get(paymentMethodId);
    });

    expect(detachCalls.length).toBe(1);
    expect(deleted).toBeNull();
  });

  test("delete payment method action enforces ownership", async () => {
    const t = convexTest(schema, modules);
    const ownerId = await createTestUser(t, true);
    const otherUserId = await createTestUser(t, true);

    const paymentMethodId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("paymentMethods", {
        userId: ownerId,
        stripePaymentMethodId: "pm_owner_only_123",
        type: "card",
        last4: "4242",
        brand: "visa",
        isDefault: true,
        createdAt: new Date().toISOString(),
      });
    });

    const asOtherUser = t.withIdentity({
      subject: otherUserId,
      email: "other@test.com",
    });

    await expect(
      asOtherUser.action(api.payments.deletePaymentMethod, {
        paymentMethodId,
      }),
    ).rejects.toThrow("Payment method not found");
  });

  test("create payment intent", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Mock Stripe API response
    const mockPaymentIntent = {
      id: "pi_test_123",
      amount: 5000,
      currency: "usd",
      status: "requires_payment_method",
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return {
          ok: true,
          json: async () => mockPaymentIntent,
        } as Response;
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const result = await asUser.action(api.payments.createPaymentIntent, {
      amount: 50,
      currency: "usd",
      customerId: "cus_test_123",
      invoiceId,
      paymentType: "deposit",
    });

    expect(result.id).toBe("pi_test_123");
    expect(result.amount).toBe(5000);
  });

  test("createStripeInvoiceAfterDeposit uses invoice items even when service Stripe price IDs are missing", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId, serviceId } =
      await createTestAppointmentWithInvoice(t, userId, adminId);

    await t.run(async (ctx: any) => {
      await ctx.db.patch(serviceId, { stripePriceIds: [] });
    });
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });

    const invoiceItemBodies: string[] = [];
    const invoiceBodies: string[] = [];
    const requestOrder: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        const body =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : typeof options?.body === "string"
              ? options.body
              : "";

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              invoice_settings: { default_payment_method: undefined },
            }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          requestOrder.push("POST /invoiceitems");
          invoiceItemBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: `ii_${invoiceItemBodies.length}` }),
          } as Response;
        }

        if (
          urlString.endsWith("/invoices") &&
          options?.method === "POST"
        ) {
          requestOrder.push("POST /invoices");
          invoiceBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: "in_backfill_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_backfill_123/finalize")) {
          requestOrder.push("POST /invoices/finalize");
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_backfill_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_backfill_123/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_backfill_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_backfill_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_backfill_123",
            }),
          } as Response;
        }

        return {
          ok: true,
          json: async () => ({ id: "stripe_test_123" }),
        } as Response;
      }),
    );

    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    const previousConvexTest = env.CONVEX_TEST;
    env.NODE_ENV = "development";
    env.CONVEX_TEST = "false";

    try {
      await t.action(internal.payments.createStripeInvoiceAfterDeposit, {
        invoiceId,
        appointmentId,
      });
    } finally {
      env.NODE_ENV = previousNodeEnv;
      env.CONVEX_TEST = previousConvexTest;
    }

    expect(invoiceItemBodies.length).toBeGreaterThan(0);
    // Draft invoice must be created first with pending_invoice_items_behavior=exclude
    // and every line item attached directly to that invoice so items never orphan
    // on the customer profile.
    expect(requestOrder[0]).toBe("POST /invoices");
    expect(requestOrder[requestOrder.length - 1]).toBe("POST /invoices/finalize");
    expect(
      invoiceBodies.every((body) =>
        body.includes("pending_invoice_items_behavior=exclude"),
      ),
    ).toBe(true);
    expect(
      invoiceItemBodies.every((body) => body.includes("invoice=in_backfill_123")),
    ).toBe(true);
    // Price IDs are intentionally missing in the service, so invoice item creation
    // must use amount-based line items from invoice.items.
    expect(invoiceItemBodies.some((body) => body.includes("price="))).toBe(
      false,
    );
    expect(invoiceItemBodies.some((body) => body.includes("amount="))).toBe(
      true,
    );
    expect(invoiceItemBodies.some((body) => body.includes("quantity="))).toBe(
      false,
    );
    expect(invoiceBodies.some((body) => body.includes("due_date="))).toBe(true);
    expect(invoiceBodies.some((body) => body.includes("days_until_due="))).toBe(
      false,
    );

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.stripeInvoiceId).toBe("in_backfill_123");
    expect(invoice?.stripeInvoiceUrl).toBe(
      "https://stripe.test/invoices/in_backfill_123",
    );
  });

  test("createStripeInvoiceAfterDeposit deletes draft invoice if attaching a line item fails", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });
    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.run(async (ctx: any) => {
      await ctx.db.patch(userId, { stripeCustomerId: "cus_cleanup_123" });
    });
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_cleanup_123",
      status: "draft",
    });

    const deletedDrafts: string[] = [];
    const deletedItems: string[] = [];
    const cleanupOrder: string[] = [];
    let finalizeCalls = 0;
    let itemAttempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({ id: "cus_cleanup_123" }),
          } as Response;
        }
        if (urlString.includes("/invoices?customer=")) {
          return {
            ok: true,
            json: async () => ({ data: [] }),
          } as Response;
        }
        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "in_draft_to_delete", status: "draft" }),
          } as Response;
        }
        if (
          urlString.includes("/invoiceitems/") &&
          options?.method === "DELETE"
        ) {
          const itemId = urlString.split("/").pop() ?? "";
          deletedItems.push(itemId);
          cleanupOrder.push(`DELETE /invoiceitems/${itemId}`);
          return {
            ok: true,
            json: async () => ({ id: itemId, deleted: true }),
          } as Response;
        }
        if (urlString.includes("/invoiceitems")) {
          itemAttempt += 1;
          if (itemAttempt === 2) {
            return {
              ok: false,
              status: 400,
              text: async () =>
                JSON.stringify({ error: { message: "Simulated item failure" } }),
            } as Response;
          }
          return {
            ok: true,
            json: async () => ({ id: `ii_${itemAttempt}` }),
          } as Response;
        }
        if (
          urlString.endsWith("/invoices/in_draft_to_delete") &&
          options?.method === "DELETE"
        ) {
          deletedDrafts.push("in_draft_to_delete");
          cleanupOrder.push("DELETE /invoices/in_draft_to_delete");
          return {
            ok: true,
            json: async () => ({ id: "in_draft_to_delete", deleted: true }),
          } as Response;
        }
        if (urlString.includes("/finalize")) {
          finalizeCalls += 1;
        }
        return {
          ok: true,
          json: async () => ({ id: "stripe_test_123" }),
        } as Response;
      }),
    );

    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    const previousConvexTest = env.CONVEX_TEST;
    env.NODE_ENV = "development";
    env.CONVEX_TEST = "false";

    try {
      await expect(
        t.action(internal.payments.createStripeInvoiceAfterDeposit, {
          invoiceId,
          appointmentId,
        }),
      ).rejects.toThrow("Simulated item failure");
    } finally {
      env.NODE_ENV = previousNodeEnv;
      env.CONVEX_TEST = previousConvexTest;
    }

    expect(deletedItems).toEqual(["ii_1"]);
    expect(deletedDrafts).toEqual(["in_draft_to_delete"]);
    expect(cleanupOrder).toEqual([
      "DELETE /invoiceitems/ii_1",
      "DELETE /invoices/in_draft_to_delete",
    ]);
    expect(finalizeCalls).toBe(0);
    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.stripeInvoiceId).toBeUndefined();
  });

  test("createStripeInvoiceAfterDeposit skips send for charge_automatically collection", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        remainingBalanceCollectionMethod: "charge_automatically",
      });
    });

    const calledUrls: string[] = [];
    const invoiceBodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        calledUrls.push(urlString);
        const body =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : typeof options?.body === "string"
              ? options.body
              : "";

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              invoice_settings: { default_payment_method: "pm_test_123" },
            }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          invoiceBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: "in_auto_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_auto_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_auto_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_auto_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_auto_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_auto_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_auto_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    await t.action(internal.payments.createStripeInvoiceAfterDeposit, {
      invoiceId,
      appointmentId,
    });

    expect(
      calledUrls.some((url) => url.includes("/invoices/in_auto_123/send")),
    ).toBe(false);
    expect(
      invoiceBodies.some((body) =>
        body.includes("collection_method=charge_automatically"),
      ),
    ).toBe(true);
    expect(invoiceBodies.some((body) => body.includes("due_date="))).toBe(
      false,
    );
  });

  test("createStripeInvoiceAfterDeposit sends invoice for send_invoice collection", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });

    const calledUrls: string[] = [];
    const invoiceBodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        calledUrls.push(urlString);
        const body =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : typeof options?.body === "string"
              ? options.body
              : "";

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              invoice_settings: { default_payment_method: undefined },
            }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          invoiceBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: "in_manual_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_manual_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_manual_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_manual_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_manual_123/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_manual_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_manual_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_manual_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_manual_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_manual_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    await t.action(internal.payments.createStripeInvoiceAfterDeposit, {
      invoiceId,
      appointmentId,
    });

    expect(calledUrls.some((url) => url.includes("/invoices/in_manual_123/send"))).toBe(
      true,
    );
    expect(
      invoiceBodies.some((body) =>
        body.includes("collection_method=send_invoice"),
      ),
    ).toBe(true);
    expect(invoiceBodies.some((body) => body.includes("due_date="))).toBe(true);
    expect(invoiceBodies.some((body) => body.includes("days_until_due="))).toBe(
      false,
    );
  });

  test("createStripeInvoiceAfterDeposit persists Stripe linkage even when send fails", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });

    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        calledUrls.push(urlString);

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              email: "test@example.com",
              invoice_settings: { default_payment_method: "pm_test_123" },
            }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "in_send_fail_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_send_fail_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_send_fail_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_send_fail_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_send_fail_123/send")) {
          return {
            ok: false,
            text: async () => "send failed",
          } as Response;
        }

        if (urlString.includes("/invoices/in_send_fail_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_send_fail_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_send_fail_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    await t.action(internal.payments.createStripeInvoiceAfterDeposit, {
      invoiceId,
      appointmentId,
    });

    expect(
      calledUrls.some((url) => url.includes("/invoices/in_send_fail_123/send")),
    ).toBe(true);
    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.stripeInvoiceId).toBe("in_send_fail_123");
    expect(invoice?.stripeInvoiceUrl).toBe(
      "https://stripe.test/invoices/in_send_fail_123",
    );
    expect(invoice?.status).toBe("sent");
  });

  test("createStripeInvoiceAfterDeposit is idempotent when Stripe linkage already exists", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              email: "test@example.com",
            }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "in_idempotent_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_idempotent_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_idempotent_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_idempotent_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_idempotent_123/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_idempotent_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_idempotent_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    await t.action(internal.payments.createStripeInvoiceAfterDeposit, {
      invoiceId,
      appointmentId,
    });

    const secondCallFetch = vi.fn(async () => {
      throw new Error("Idempotent second call should not hit Stripe");
    });
    vi.stubGlobal("fetch", secondCallFetch as any);

    const secondResult = await t.action(
      internal.payments.createStripeInvoiceAfterDeposit,
      {
        invoiceId,
        appointmentId,
      },
    );

    expect(secondResult.stripeInvoiceId).toBe("in_idempotent_123");
    expect(secondResult.stripeInvoiceUrl).toBe(
      "https://stripe.test/invoices/in_idempotent_123",
    );
    expect(secondCallFetch).not.toHaveBeenCalled();
  });

  test("reissueStripeInvoice voids the existing unpaid invoice and recreates it with updated billing settings", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: true,
        depositPaymentIntentId: "pi_deposit_test_123",
        status: "sent",
        stripeInvoiceId: "in_old_123",
        stripeInvoiceUrl: "https://stripe.test/invoices/in_old_123",
        remainingBalanceCollectionMethod: "send_invoice",
      });
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    await asAdmin.mutation(api.invoices.updateBillingSettings, {
      invoiceId,
      dueDate: "2024-12-20",
      remainingBalanceCollectionMethod: "charge_automatically",
    });

    const calledUrls: string[] = [];
    const invoiceBodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        calledUrls.push(urlString);
        const body =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : typeof options?.body === "string"
              ? options.body
              : "";

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({ id: "cus_test_123" }),
          } as Response;
        }

        if (urlString.endsWith("/invoices/in_old_123") && options?.method === "GET") {
          return {
            ok: true,
            json: async () => ({
              id: "in_old_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_old_123",
            }),
          } as Response;
        }

        if (urlString.endsWith("/invoices/in_old_123/void")) {
          return {
            ok: true,
            json: async () => ({ id: "in_old_123", status: "void" }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          invoiceBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: "in_reissued_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_reissued_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_reissued_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_reissued_123",
            }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_reissued_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_reissued_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_reissued_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const result = await asAdmin.action(api.payments.reissueStripeInvoice, {
      invoiceId,
    });

    expect(result.stripeInvoiceId).toBe("in_reissued_123");
    expect(calledUrls.some((url) => url.includes("/invoices/in_old_123/void"))).toBe(
      true,
    );
    expect(
      calledUrls.some((url) => url.includes("/invoices/in_reissued_123/send")),
    ).toBe(false);
    expect(
      invoiceBodies.some((body) =>
        body.includes("collection_method=charge_automatically"),
      ),
    ).toBe(true);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.stripeInvoiceId).toBe("in_reissued_123");
    expect(invoice?.remainingBalanceCollectionMethod).toBe(
      "charge_automatically",
    );
    expect(invoice?.dueDate).toBe("2024-12-20");
  });

  test("reissueStripeInvoice rejects paid invoices", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: true,
        depositPaymentIntentId: "pi_deposit_test_123",
        status: "paid",
        paidDate: "2024-12-02",
      });
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });

    await expect(
      asAdmin.action(api.payments.reissueStripeInvoice, {
        invoiceId,
      }),
    ).rejects.toThrow("Paid invoices cannot be reissued");
  });

  test("syncPaymentStatus does not infer final payment from remaining-balance payment intent search", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_123",
      status: "sent",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/payment_intents/pi_deposit_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "pi_deposit_123",
              status: "succeeded",
              amount: 5000,
            }),
          } as Response;
        }

        // Old logic used to scan payment intents by customer + amount and mark paid.
        // Keep a matching PI available to ensure new logic ignores it.
        if (urlString.includes("/payment_intents?customer=")) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: "pi_false_match_123",
                  status: "succeeded",
                  amount: 5000,
                  created: Math.floor(Date.now() / 1000),
                },
              ],
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const asUser = t.withIdentity({
      subject: userId,
      email: "test@example.com",
    });
    const result = await asUser.action(api.payments.syncPaymentStatus, {
      invoiceId,
    });

    expect(result.updated).toBe(false);
    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.status).not.toBe("paid");
    expect(invoice?.finalPaymentIntentId).toBeUndefined();
  });

  test("syncPaymentStatus allows admins to sync a customer's invoice", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: false,
        depositPaymentIntentId: "pi_admin_sync_123",
        status: "sent",
      });
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/payment_intents/pi_admin_sync_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "pi_admin_sync_123",
              status: "succeeded",
              amount: 5000,
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ data: [] }) } as Response;
      }),
    );

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const result = await asAdmin.action(api.payments.syncPaymentStatus, {
      invoiceId,
    });

    expect(result.updated).toBe(true);
    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.depositPaid).toBe(true);
  });

  test("backfillMissingStripeInvoices dry-run reports candidates without mutation", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_123",
      status: "draft",
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const result = await asAdmin.action(api.payments.backfillMissingStripeInvoices, {
      dryRun: true,
      limit: 10,
    });

    expect(result.candidates).toBeGreaterThan(0);
    expect(result.skipped).toBe(result.candidates);
    expect(result.succeeded).toBe(0);
    expect(result.failed).toBe(0);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.stripeInvoiceId).toBeUndefined();
  });

  test("backfillMissingStripeInvoices dry-run includes paid invoices missing final payment evidence", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: true,
        depositPaymentIntentId: "pi_deposit_123",
        finalPaymentIntentId: undefined,
        stripeInvoiceId: undefined,
        stripeInvoiceUrl: undefined,
        status: "paid",
        paidDate: "2026-02-13",
      });
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const result = await asAdmin.action(api.payments.backfillMissingStripeInvoices, {
      dryRun: true,
      limit: 10,
    });

    expect(result.candidates).toBeGreaterThanOrEqual(1);
    expect(result.skipped).toBe(result.candidates);
  });

  test("backfillMissingStripeInvoices repairs false paid state and creates Stripe invoice", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: true,
        depositPaymentIntentId: "pi_deposit_123",
        finalPaymentIntentId: "pi_deposit_123",
        status: "paid",
        paidDate: "2026-02-13",
      });
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              invoice_settings: { default_payment_method: undefined },
            }),
          } as Response;
        }
        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }
        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "in_backfill_exec_123", status: "draft" }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_exec_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_exec_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_exec_123",
            }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_exec_123/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_exec_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_exec_123",
            }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_exec_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_exec_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_exec_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const result = await asAdmin.action(api.payments.backfillMissingStripeInvoices, {
      dryRun: false,
      limit: 10,
    });

    expect(result.patched).toBeGreaterThanOrEqual(1);
    expect(result.succeeded).toBeGreaterThanOrEqual(1);
    expect(result.failed).toBe(0);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.status).toBe("sent");
    expect(invoice?.finalPaymentIntentId).toBeUndefined();
    expect(invoice?.stripeInvoiceId).toBe("in_backfill_exec_123");
    expect(invoice?.stripeInvoiceUrl).toBe(
      "https://stripe.test/invoices/in_backfill_exec_123",
    );
  });

  test("backfillMissingStripeInvoices repairs paid invoice without final evidence", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(t, userId, adminId);
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        depositPaid: true,
        depositPaymentIntentId: "pi_deposit_789",
        finalPaymentIntentId: undefined,
        status: "paid",
        paidDate: "2026-02-13",
      });
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({
              id: "cus_test_123",
              email: "test@example.com",
              invoice_settings: { default_payment_method: undefined },
            }),
          } as Response;
        }
        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }
        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_missing_final_123",
              status: "draft",
            }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_missing_final_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_missing_final_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_missing_final_123",
            }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_missing_final_123/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_missing_final_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_missing_final_123",
            }),
          } as Response;
        }
        if (urlString.includes("/invoices/in_backfill_missing_final_123")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_backfill_missing_final_123",
              status: "open",
              hosted_invoice_url:
                "https://stripe.test/invoices/in_backfill_missing_final_123",
            }),
          } as Response;
        }
        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });
    const result = await asAdmin.action(api.payments.backfillMissingStripeInvoices, {
      dryRun: false,
      limit: 10,
    });

    expect(result.patched).toBeGreaterThanOrEqual(1);
    expect(result.succeeded).toBeGreaterThanOrEqual(1);
    expect(result.failed).toBe(0);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.status).toBe("sent");
    expect(invoice?.finalPaymentIntentId).toBeUndefined();
    expect(invoice?.stripeInvoiceId).toBe("in_backfill_missing_final_123");
    expect(invoice?.stripeInvoiceUrl).toBe(
      "https://stripe.test/invoices/in_backfill_missing_final_123",
    );
  });

  test("createStripeCoupon normalizes spaces for Stripe coupon ids", async () => {
    const t = convexTest(schema, modules);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin-coupon@test.com",
        role: "admin",
      });
    });
    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin-coupon@test.com",
    });
    const couponBodies: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        const body =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : typeof options?.body === "string"
              ? options.body
              : "";

        if (urlString.endsWith("/coupons") && options?.method === "POST") {
          couponBodies.push(body);
          return {
            ok: true,
            json: async () => ({ id: "25_REVIEW" }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const result = await asAdmin.action(api.payments.createStripeCoupon, {
      couponCode: "25 REVIEW",
      discountType: "amount",
      discountValue: 25,
      duration: "once",
    });

    expect(result).toEqual({ success: true, id: "25_REVIEW" });
    expect(couponBodies[0]).toContain("id=25_REVIEW");
    expect(couponBodies[0]).toContain("amount_off=2500");
  });

  test("applyCouponToInvoice and removeDiscountFromInvoice", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { appointmentId, invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Mock fetch for Stripe calls
    const calledUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        calledUrls.push(urlString);

        if (urlString.includes("/coupons/")) {
          if (urlString.includes("COUPON404")) {
            return {
              ok: false,
              status: 404,
              text: async () => "Not found",
            } as Response;
          }
          return {
            ok: true,
            json: async () => ({ id: "SAVE20", valid: true }),
          } as Response;
        }

        if (urlString.endsWith("/coupons") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "SAVE20" }),
          } as Response;
        }

        if (urlString.includes("/invoices/") && urlString.endsWith("/void")) {
          return { ok: true, json: async () => ({ id: "voided" }) } as Response;
        }

        if (urlString.includes("/customers/")) {
          return {
            ok: true,
            json: async () => ({ id: "cus_test_123", email: "test@example.com" }),
          } as Response;
        }

        if (urlString.includes("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_test_123" }) } as Response;
        }

        if (urlString.endsWith("/invoices") && options?.method === "POST") {
          return {
            ok: true,
            json: async () => ({ id: "in_coupon_123", status: "draft" }),
          } as Response;
        }

        if (urlString.includes("/invoices/in_coupon_123/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_coupon_123",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_coupon_123",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    // Apply deposit paid first so it triggers Stripe invoice creation when coupon applied
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_deposit_test_123",
      status: "draft",
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });

    // 1. Apply a coupon
    const applyResult = await asAdmin.action(api.payments.applyCouponToInvoice, {
      invoiceId,
      couponCode: "25 REVIEW",
      discountType: "percent",
      discountValue: 20,
    });

    expect(applyResult.success).toBe(true);
    expect(applyResult.discountAmount).toBe(20); // 20% of 100 (subtotal) = 20
    expect(applyResult.newTotal).toBe(80); // 100 - 20 = 80
    expect(applyResult.newRemainingBalance).toBe(30); // 80 - 50 (deposit) = 30

    // Verify database was updated
    let invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.couponCode).toBe("25_REVIEW");
    expect(invoice?.discountAmount).toBe(20);
    expect(invoice?.total).toBe(80);
    expect(invoice?.remainingBalance).toBe(30);
    expect(invoice?.stripeInvoiceId).toBe("in_coupon_123");

    // 2. Remove coupon
    const removeResult = await asAdmin.action(api.payments.removeDiscountFromInvoice, {
      invoiceId,
    });
    expect(removeResult.success).toBe(true);

    invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.couponCode).toBeUndefined();
    expect(invoice?.discountAmount).toBeUndefined();
    expect(invoice?.total).toBe(100);
    expect(invoice?.remainingBalance).toBe(50);
  });

  test("applyCouponToInvoice can use an existing Stripe coupon by code only", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const urlString = typeof url === "string" ? url : url.toString();

        if (urlString.includes("/coupons/VIP_CANAM")) {
          return {
            ok: true,
            json: async () => ({
              id: "VIP_CANAM",
              valid: true,
              amount_off: 2500,
              currency: "usd",
            }),
          } as Response;
        }

        return { ok: true, json: async () => ({ id: "stripe_test_123" }) } as Response;
      }),
    );

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });

    const applyResult = await asAdmin.action(api.payments.applyCouponToInvoice, {
      invoiceId,
      couponCode: "VIP CANAM",
    });

    expect(applyResult.success).toBe(true);
    expect(applyResult.discountAmount).toBe(25);
    expect(applyResult.newTotal).toBe(75);
    expect(applyResult.newRemainingBalance).toBe(25);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.couponCode).toBe("VIP_CANAM");
    expect(invoice?.discountAmount).toBe(25);
    expect(invoice?.total).toBe(75);
    expect(invoice?.remainingBalance).toBe(25);
  });

  test("applyCouponToInvoice allows a paid invoice that still has a remaining balance", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    // Simulate the reported state: invoice marked paid with a balance still owed
    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        status: "paid",
        depositPaid: true,
        paidDate: "2024-12-01",
      });
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("/coupons/")) {
          return {
            ok: true,
            json: async () => ({ id: "SAVE20", valid: true }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });

    const applyResult = await asAdmin.action(api.payments.applyCouponToInvoice, {
      invoiceId,
      couponCode: "SAVE20",
      discountType: "percent",
      discountValue: 20,
    });

    expect(applyResult.success).toBe(true);
    expect(applyResult.discountAmount).toBe(20);
    expect(applyResult.newTotal).toBe(80);
    expect(applyResult.newRemainingBalance).toBe(30);

    const invoice = await t.run(async (ctx: any) => ctx.db.get(invoiceId));
    expect(invoice?.couponCode).toBe("SAVE20");
    expect(invoice?.discountAmount).toBe(20);
    expect(invoice?.total).toBe(80);
    expect(invoice?.remainingBalance).toBe(30);
    // Re-opened so the reduced balance can be collected again
    expect(invoice?.status).not.toBe("paid");
    expect(invoice?.paidDate).toBeUndefined();
  });

  test("applyCouponToInvoice and removeDiscountFromInvoice reject fully settled invoices", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("users", {
        name: "Admin",
        email: "admin@test.com",
        role: "admin",
      });
    });

    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await t.run(async (ctx: any) => {
      await ctx.db.patch(invoiceId, {
        status: "paid",
        depositPaid: true,
        remainingBalance: 0,
        paidDate: "2024-12-01",
      });
    });

    const asAdmin = t.withIdentity({
      subject: adminId,
      email: "admin@test.com",
    });

    await expect(
      asAdmin.action(api.payments.applyCouponToInvoice, {
        invoiceId,
        couponCode: "SAVE20",
        discountType: "percent",
        discountValue: 20,
      }),
    ).rejects.toThrow("Fully paid invoices cannot be modified");

    await expect(
      asAdmin.action(api.payments.removeDiscountFromInvoice, { invoiceId }),
    ).rejects.toThrow("Fully paid invoices cannot be modified");
  });

  test("validateBookingPromoCode validates coupon ids and promotion codes", async () => {
    const t = convexTest(schema, modules);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("promotion_codes")) {
          if (urlString.includes("SPRING25")) {
            return {
              ok: true,
              json: async () => ({
                data: [
                  {
                    id: "promo_spring25",
                    active: true,
                    code: "SPRING25",
                    coupon: "SPRING25OFF",
                  },
                ],
              }),
            } as Response;
          }
          return { ok: true, json: async () => ({ data: [] }) } as Response;
        }
        if (urlString.includes("/coupons/SAVE20")) {
          return {
            ok: true,
            json: async () => ({ id: "SAVE20", valid: true, percent_off: 20 }),
          } as Response;
        }
        if (urlString.includes("/coupons/SPRING25OFF")) {
          return {
            ok: true,
            json: async () => ({
              id: "SPRING25OFF",
              valid: true,
              percent_off: 25,
            }),
          } as Response;
        }
        if (urlString.includes("/coupons/MAXED")) {
          return {
            ok: true,
            json: async () => ({
              id: "MAXED",
              valid: true,
              percent_off: 10,
              max_redemptions: 5,
              times_redeemed: 5,
            }),
          } as Response;
        }
        if (urlString.includes("/coupons/")) {
          return {
            ok: false,
            status: 404,
            text: async () => "Not found",
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    // Direct coupon id (case-insensitive input)
    const couponResult = await t.action(api.payments.validateBookingPromoCode, {
      code: "save20",
      orderTotal: 150,
    });
    expect(couponResult).toEqual({
      code: "SAVE20",
      discountType: "percent",
      discountValue: 20,
      discountAmount: 30,
    });

    // Customer-facing promotion code resolves to its coupon
    const promoResult = await t.action(api.payments.validateBookingPromoCode, {
      code: "SPRING25",
      orderTotal: 200,
    });
    expect(promoResult).toEqual({
      code: "SPRING25OFF",
      discountType: "percent",
      discountValue: 25,
      discountAmount: 50,
    });

    // Redemption limit is enforced
    await expect(
      t.action(api.payments.validateBookingPromoCode, {
        code: "MAXED",
        orderTotal: 100,
      }),
    ).rejects.toThrow("redemption limit");

    // Unknown codes are rejected
    await expect(
      t.action(api.payments.validateBookingPromoCode, {
        code: "NOPE",
        orderTotal: 100,
      }),
    ).rejects.toThrow("not valid or has expired");
  });

  test("validateBookingPromoCode enforces promotion code minimum order amounts", async () => {
    const t = convexTest(schema, modules);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("promotion_codes")) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: "promo_big",
                  active: true,
                  code: "BIGORDER",
                  coupon: "BIGCOUPON",
                  restrictions: { minimum_amount: 20000 },
                },
              ],
            }),
          } as Response;
        }
        if (urlString.includes("/coupons/BIGCOUPON")) {
          return {
            ok: true,
            json: async () => ({ id: "BIGCOUPON", valid: true, percent_off: 10 }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    await expect(
      t.action(api.payments.validateBookingPromoCode, {
        code: "BIGORDER",
        orderTotal: 150,
      }),
    ).rejects.toThrow("minimum order of $200.00");

    const result = await t.action(api.payments.validateBookingPromoCode, {
      code: "BIGORDER",
      orderTotal: 250,
    });
    expect(result.code).toBe("BIGCOUPON");
    expect(result.discountAmount).toBe(25);
  });

  test("full-payment booking checkout applies the coupon and snapshots it on the draft", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: true,
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Full Pay Service",
        description: "Service for full-payment coupon test",
        basePrice: 100,
        basePriceMedium: 100,
        duration: 60,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Full Pay Booker",
      email: "full-pay@example.com",
      phone: "555-7777",
      address: {
        street: "789 Full St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [{ year: 2022, make: "Tesla", model: "Model 3", size: "medium" }],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-03",
      scheduledTime: "10:00",
      paymentOption: "full",
    });

    let checkoutRequestBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = typeof url === "string" ? url : url.toString();
        if (urlString.includes("promotion_codes")) {
          return { ok: true, json: async () => ({ data: [] }) } as Response;
        }
        if (urlString.includes("/coupons/SAVE20")) {
          return {
            ok: true,
            json: async () => ({ id: "SAVE20", valid: true, percent_off: 20 }),
          } as Response;
        }
        if (urlString.includes("checkout/sessions")) {
          if (options?.body instanceof URLSearchParams) {
            checkoutRequestBody = options.body.toString();
          } else if (typeof options?.body === "string") {
            checkoutRequestBody = options.body;
          }
          return {
            ok: true,
            json: async () => ({
              id: "cs_full_coupon_123",
              url: "https://checkout.stripe.com/full-coupon",
            }),
          } as Response;
        }
        return stripeFetchMock(url, options);
      }),
    );

    const checkout = await t.action(api.payments.createBookingCheckout, {
      draftId: booking.draftId,
      origin: "https://example.com",
      couponCode: "SAVE20",
    });

    expect(checkout.sessionId).toBe("cs_full_coupon_123");
    const bodyParams = new URLSearchParams(checkoutRequestBody);
    expect(bodyParams.get("discounts[0][coupon]")).toBe("SAVE20");

    const draft = await t.run(async (ctx: any) => ctx.db.get(booking.draftId));
    expect(draft?.couponCode).toBe("SAVE20");
    expect(draft?.couponDiscountType).toBe("percent");
    expect(draft?.couponDiscountValue).toBe(20);

    // Conversion prices the invoice from the snapshot so it matches the charge
    const converted = await t.mutation(
      internal.bookingDrafts.convertSuccessfulCheckout,
      {
        draftId: booking.draftId,
        stripeCustomerId: "cus_full_coupon",
        paymentIntentId: "pi_full_coupon",
      },
    );

    expect(converted?.total).toBe(80);
    const invoice = await t.run(async (ctx: any) =>
      converted ? ctx.db.get(converted.invoiceId) : null,
    );
    expect(invoice?.status).toBe("paid");
    expect(invoice?.subtotal).toBe(100);
    expect(invoice?.couponCode).toBe("SAVE20");
    expect(invoice?.discountAmount).toBe(20);
    expect(invoice?.total).toBe(80);
    expect(invoice?.depositAmount).toBe(80);
    expect(invoice?.remainingBalance).toBe(0);
  });

  test("deposit checkout conversion applies the coupon snapshot to the remaining balance", async () => {
    const t = convexTest(schema, modules);
    await seedBookingSetup(t, {
      includeBookableService: false,
      includeDepositSettings: true,
    });

    const serviceId = await t.run(async (ctx: any) => {
      return await ctx.db.insert("services", {
        name: "Deposit Coupon Service",
        description: "Service for deposit coupon test",
        basePrice: 100,
        basePriceMedium: 100,
        duration: 60,
        serviceType: "standard",
        isActive: true,
      });
    });

    const booking = await t.action(api.bookingDrafts.createOrUpdate, {
      name: "Deposit Coupon Booker",
      email: "deposit-coupon@example.com",
      phone: "555-8888",
      address: {
        street: "321 Deposit St",
        city: "Springfield",
        state: "IL",
        zip: "62701",
      },
      vehicles: [{ year: 2021, make: "Honda", model: "Civic", size: "medium" }],
      serviceIds: [serviceId],
      scheduledDate: "2024-12-04",
      scheduledTime: "10:00",
      paymentOption: "deposit",
    });

    await t.mutation(internal.bookingDrafts.setCouponInternal, {
      draftId: booking.draftId,
      couponCode: "SAVE20",
      couponDiscountType: "percent",
      couponDiscountValue: 20,
    });

    const converted = await t.mutation(
      internal.bookingDrafts.convertSuccessfulCheckout,
      {
        draftId: booking.draftId,
        stripeCustomerId: "cus_deposit_coupon",
        paymentIntentId: "pi_deposit_coupon",
      },
    );

    expect(converted?.total).toBe(80);
    const invoice = await t.run(async (ctx: any) =>
      converted ? ctx.db.get(converted.invoiceId) : null,
    );
    expect(invoice?.status).toBe("draft");
    expect(invoice?.couponCode).toBe("SAVE20");
    expect(invoice?.discountAmount).toBe(20);
    expect(invoice?.total).toBe(80);
    expect(invoice?.depositAmount).toBe(50);
    expect(invoice?.remainingBalance).toBe(30);
    expect(invoice?.dueDate).toBe("2024-12-07");
  });

  test("createPaymentIntent requires auth and sends form-encoded metadata and automatic_payment_methods", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      const id = await ctx.db.insert("users", {
        name: "Admin",
        email: "admin-pi@test.com",
        role: "admin",
      });
      await ctx.db.patch(id, { clerkUserId: id });
      return id;
    });
    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );

    await expect(
      t.action(api.payments.createPaymentIntent, {
        amount: 50,
        currency: "usd",
        customerId: "cus_test_123",
        invoiceId,
        paymentType: "deposit",
      }),
    ).rejects.toThrow("Not authenticated");

    let capturedBody = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string | URL, options?: RequestInit) => {
        capturedBody =
          options?.body instanceof URLSearchParams
            ? options.body.toString()
            : String(options?.body ?? "");
        return {
          ok: true,
          json: async () => ({ id: "pi_encoded_123", amount: 5000 }),
        } as Response;
      }),
    );

    const asUser = t.withIdentity({ subject: userId, email: "test@example.com" });
    await asUser.action(api.payments.createPaymentIntent, {
      amount: 50,
      currency: "usd",
      customerId: "cus_test_123",
      invoiceId,
      paymentType: "deposit",
    });

    const params = new URLSearchParams(capturedBody);
    expect(params.get("metadata[invoiceId]")).toBe(String(invoiceId));
    expect(params.get("metadata[type]")).toBe("deposit");
    expect(params.get("automatic_payment_methods[enabled]")).toBe("true");
    expect(params.get("metadata")).toBeNull();
    expect(params.get("automatic_payment_methods")).toBeNull();
  });

  test("setDefaultPaymentMethod rejects another user's payment method", async () => {
    const t = convexTest(schema, modules);
    const userA = await createTestUser(t, true);
    const userB = await t.run(async (ctx: any) => {
      const id = await ctx.db.insert("users", {
        name: "Other User",
        email: "other-pm@test.com",
        role: "client",
        timesServiced: 0,
        totalSpent: 0,
        status: "active",
      });
      await ctx.db.patch(id, { clerkUserId: id });
      return id;
    });
    const pmB = await t.run(async (ctx: any) => {
      return await ctx.db.insert("paymentMethods", {
        userId: userB,
        stripePaymentMethodId: "pm_other_123",
        type: "card",
        last4: "4242",
        brand: "visa",
        isDefault: false,
        createdAt: new Date().toISOString(),
      });
    });

    const asUserA = t.withIdentity({ subject: userA, email: "test@example.com" });
    await expect(
      asUserA.mutation(api.payments.setDefaultPaymentMethod, {
        paymentMethodId: pmB,
      }),
    ).rejects.toThrow("Payment method not found");
  });

  test("validateBookingPromoCode resolves 2025-09-30.clover promotion.coupon payloads", async () => {
    const t = convexTest(schema, modules);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        const urlString = String(url);
        if (urlString.includes("/promotion_codes")) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: "promo_clover_1",
                  active: true,
                  promotion: { type: "coupon", coupon: "CLOVER20" },
                },
              ],
            }),
          } as Response;
        }
        if (urlString.includes("/coupons/CLOVER20")) {
          return {
            ok: true,
            json: async () => ({
              id: "CLOVER20",
              percent_off: 20,
              valid: true,
            }),
          } as Response;
        }
        return { ok: false, status: 404, text: async () => "not found" } as Response;
      }),
    );

    const result = await t.action(api.payments.validateBookingPromoCode, {
      code: "FALL20",
      orderTotal: 200,
    });
    expect(result).toEqual({
      code: "CLOVER20",
      discountType: "percent",
      discountValue: 20,
      discountAmount: 40,
    });
  });

  test("reissueStripeInvoice deletes attached draft invoiceitems before deleting a draft invoice", async () => {
    const t = convexTest(schema, modules);
    const userId = await createTestUser(t, true);
    const adminId = await t.run(async (ctx: any) => {
      const id = await ctx.db.insert("users", {
        name: "Admin",
        email: "admin-retire@test.com",
        role: "admin",
      });
      await ctx.db.patch(id, { clerkUserId: id });
      return id;
    });
    const { invoiceId } = await createTestAppointmentWithInvoice(
      t,
      userId,
      adminId,
    );
    await t.mutation(internal.invoices.updateDepositStatusInternal, {
      invoiceId,
      depositPaid: true,
      depositPaymentIntentId: "pi_dep_retire",
      status: "draft",
    });
    await t.mutation(internal.invoices.updateStripeInvoiceData, {
      invoiceId,
      stripeInvoiceId: "in_old_draft_1",
      stripeInvoiceUrl: "https://stripe.test/old",
      status: "draft",
    });

    const ops: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, options?: RequestInit) => {
        const urlString = String(url);
        const method = (options?.method ?? "GET").toUpperCase();
        ops.push(`${method} ${urlString.replace("https://api.stripe.com/v1/", "")}`);

        if (method === "GET" && urlString.endsWith("/invoices/in_old_draft_1")) {
          return {
            ok: true,
            json: async () => ({ id: "in_old_draft_1", status: "draft" }),
          } as Response;
        }
        if (method === "GET" && urlString.includes("invoiceitems?invoice=in_old_draft_1")) {
          return {
            ok: true,
            json: async () => ({
              data: [{ id: "ii_attached_1" }, { id: "ii_attached_2" }],
              has_more: false,
            }),
          } as Response;
        }
        if (method === "DELETE" && urlString.includes("/invoiceitems/")) {
          return { ok: true, json: async () => ({ deleted: true }) } as Response;
        }
        if (method === "DELETE" && urlString.endsWith("/invoices/in_old_draft_1")) {
          return { ok: true, json: async () => ({ deleted: true }) } as Response;
        }
        if (method === "GET" && urlString.includes("/customers/")) {
          return { ok: true, json: async () => ({ id: "cus_test_123", email: "test@example.com" }) } as Response;
        }
        if (method === "POST" && urlString.endsWith("/invoices")) {
          return { ok: true, json: async () => ({ id: "in_new_2", status: "draft" }) } as Response;
        }
        if (method === "POST" && urlString.endsWith("/invoiceitems")) {
          return { ok: true, json: async () => ({ id: "ii_new_1" }) } as Response;
        }
        if (method === "POST" && urlString.endsWith("/invoices/in_new_2/finalize")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_new_2",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_new_2",
            }),
          } as Response;
        }
        if (method === "POST" && urlString.endsWith("/invoices/in_new_2/send")) {
          return {
            ok: true,
            json: async () => ({
              id: "in_new_2",
              status: "open",
              hosted_invoice_url: "https://stripe.test/invoices/in_new_2",
            }),
          } as Response;
        }
        return { ok: true, json: async () => ({ id: "ok" }) } as Response;
      }),
    );

    const asAdmin = t.withIdentity({ subject: adminId, email: "admin-retire@test.com" });
    await asAdmin.action(api.payments.reissueStripeInvoice, { invoiceId });

    const deleteItem1Idx = ops.indexOf("DELETE invoiceitems/ii_attached_1");
    const deleteItem2Idx = ops.indexOf("DELETE invoiceitems/ii_attached_2");
    const deleteDraftIdx = ops.indexOf("DELETE invoices/in_old_draft_1");
    expect(deleteItem1Idx).toBeGreaterThan(-1);
    expect(deleteItem2Idx).toBeGreaterThan(-1);
    expect(deleteDraftIdx).toBeGreaterThan(deleteItem1Idx);
    expect(deleteDraftIdx).toBeGreaterThan(deleteItem2Idx);
  });
});
