import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  businessNotificationSettingsValidator,
  notificationEventValidator,
  userNotificationPreferencesValidator,
} from "./lib/notificationSettings";

const tripLogLocationValidator = v.object({
  addressLabel: v.optional(v.string()),
  street: v.optional(v.string()),
  city: v.optional(v.string()),
  state: v.optional(v.string()),
  postalCode: v.optional(v.string()),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
});

const bookingBeforePhotoValidator = v.object({
  key: v.string(),
  fileName: v.string(),
  contentType: v.string(),
  sizeBytes: v.number(),
  uploadedAt: v.number(),
});

// Customize users table to include role and basic info
const schema = defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    image: v.optional(v.string()),
    // Clerk integration
    clerkUserId: v.optional(v.string()),
    // Custom fields
    role: v.optional(v.union(v.literal("admin"), v.literal("client"))),
    // Client fields (users are clients)
    address: v.optional(
      v.object({
        street: v.string(),
        city: v.string(),
        state: v.string(),
        zip: v.string(),
      }),
    ),
    timesServiced: v.optional(v.number()),
    totalSpent: v.optional(v.number()),
    status: v.optional(v.union(v.literal("active"), v.literal("inactive"))),
    cancellationCount: v.optional(v.number()),
    notes: v.optional(v.string()),
    // Payment fields
    stripeCustomerId: v.optional(v.string()),
    notificationPreferences: v.optional(userNotificationPreferencesValidator),
    pushTokens: v.optional(
      v.array(
        v.object({
          token: v.string(),
          platform: v.union(
            v.literal("ios"),
            v.literal("android"),
            v.literal("web"),
          ),
          updatedAt: v.number(),
        }),
      ),
    ),
  })
    .index("by_email", ["email"])
    .index("by_clerk_user_id", ["clerkUserId"])
    .index("by_role", ["role"])
    .index("by_status", ["status"]),

  // Business Information
  businessInfo: defineTable({
    name: v.string(),
    owner: v.string(),
    address: v.string(),
    cityStateZip: v.string(),
    country: v.string(),
    logoId: v.optional(v.id("_storage")),
    notificationSettings: v.optional(businessNotificationSettingsValidator),
    giftCardProductId: v.optional(v.string()),
  }),

  // Vehicle information
  vehicles: defineTable({
    userId: v.id("users"),
    year: v.number(),
    make: v.string(),
    model: v.string(),
    vehicleTypeId: v.optional(v.id("vehicleTypes")),
    vehicleTypeOverrideBy: v.optional(v.id("users")),
    vehicleTypeOverrideAt: v.optional(v.number()),
    classification: v.optional(
      v.object({
        source: v.union(
          v.literal("fuelEconomy"),
          v.literal("vpic"),
          v.literal("manual"),
          v.literal("fallback"),
        ),
        confidence: v.union(
          v.literal("high"),
          v.literal("medium"),
          v.literal("low"),
        ),
        rawCategory: v.optional(v.string()),
        needsAdminReview: v.boolean(),
      }),
    ),
    size: v.optional(
      v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
    ),
    color: v.optional(v.string()),
    licensePlate: v.optional(v.string()),
    notes: v.optional(v.string()),
  }).index("by_user", ["userId"]),

  vehicleCategoryReconciliations: defineTable({
    evidenceUrls: v.optional(v.array(v.string())),
    vehicleId: v.id("vehicles"), issue: v.number(), reconciledAt: v.number(),
    before: v.object({
      year: v.optional(v.number()), make: v.optional(v.string()), model: v.optional(v.string()),
      vehicleTypeId: v.optional(v.id("vehicleTypes")),
      size: v.optional(v.union(v.literal("small"),v.literal("medium"),v.literal("large"))),
      classification: v.optional(v.object({
        source: v.union(v.literal("fuelEconomy"),v.literal("vpic"),v.literal("manual"),v.literal("fallback")),
        confidence: v.union(v.literal("high"),v.literal("medium"),v.literal("low")),
        rawCategory:v.optional(v.string()), needsAdminReview:v.boolean(),
      })),
    }),
    action:v.union(v.literal("assigned"),v.literal("flagged")),
    vehicleTypeId:v.optional(v.id("vehicleTypes")),
    source:v.union(v.literal("fuelEconomy"),v.literal("vpic"),v.literal("fallback"),v.literal("manual")), rawCategory:v.string(),
  }).index("by_vehicle",["vehicleId"]),

  vehicleTypes: defineTable({
    name: v.string(),
    slug: v.string(),
    legacySize: v.union(
      v.literal("small"),
      v.literal("medium"),
      v.literal("large"),
    ),
    isActive: v.boolean(),
    displayOrder: v.number(),
    apiAliases: v.optional(v.array(v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"])
    .index("by_active", ["isActive"]),

  // Service Categories
  serviceCategories: defineTable({
    name: v.string(),
    slug: v.optional(v.string()),
    type: v.union(
      v.literal("standard"),
      v.literal("subscription"),
      v.literal("addon"),
    ),
    displayOrder: v.optional(v.number()),
  }),

  // Deposit Settings (global deposit product)
  depositSettings: defineTable({
    amountPerVehicle: v.number(), // Deposit amount per vehicle (default $50)
    stripeProductId: v.optional(v.string()), // Stripe product ID for deposit
    stripePriceId: v.optional(v.string()), // Stripe price ID for deposit
    isActive: v.boolean(),
  }),

  // Pet Fee Settings
  petFeeSettings: defineTable({
    basePriceSmall: v.number(),
    basePriceMedium: v.number(),
    basePriceLarge: v.number(),
    timeAddMinutes: v.optional(v.number()),
    isActive: v.boolean(),
  }),

  // Travel Fee Settings
  travelFeeSettings: defineTable({
    originStreet: v.optional(v.string()),
    originCity: v.optional(v.string()),
    originState: v.optional(v.string()),
    originZip: v.optional(v.string()),
    originLatitude: v.optional(v.number()),
    originLongitude: v.optional(v.number()),
    freeRadiusMiles: v.number(),
    shortRangeMaxMiles: v.optional(v.number()),
    midRangeMaxMiles: v.number(),
    longRangeMaxMiles: v.number(),
    shortRangeFee: v.optional(v.number()),
    midRangeFee: v.number(),
    longRangeFee: v.number(),
    perMileRateAfterLongRange: v.number(),
    shortRangeBufferMinutes: v.optional(v.number()),
    midRangeBufferMinutes: v.number(),
    longRangeBufferMinutes: v.number(),
    isActive: v.boolean(),
  }),

  // Services and Subscriptions
  services: defineTable({
    name: v.string(),
    description: v.string(),
    basePrice: v.number(), // deprecated - kept for backwards compatibility
    basePriceSmall: v.optional(v.number()),
    basePriceMedium: v.optional(v.number()),
    basePriceLarge: v.optional(v.number()),
    duration: v.number(), // in minutes
    serviceType: v.optional(
      v.union(
        v.literal("standard"),
        v.literal("subscription"),
        v.literal("addon"),
      ),
    ),
    bookingRole: v.optional(
      v.union(
        v.literal("core"),
        v.literal("upgrade"),
        v.literal("addon"),
      ),
    ),
    isSubscribable: v.optional(v.boolean()),
    subscriptionFrequencies: v.optional(
      v.array(v.union(v.literal("monthly"), v.literal("biweekly"))),
    ),
    disallowWhenPetHair: v.optional(v.boolean()),
    disallowWhenDirtyMud: v.optional(v.boolean()),
    categoryId: v.optional(v.id("serviceCategories")), // legacy field
    includedServiceIds: v.optional(v.array(v.id("services"))),
    isActive: v.boolean(),
    showOnLandingPage: v.optional(v.boolean()),
    // NEW FIELDS:
    features: v.optional(v.array(v.string())), // Service features list
    icon: v.optional(v.string()), // Emoji or icon identifier
    stripeProductId: v.optional(v.string()), // Stripe product ID
    stripePriceIds: v.optional(v.array(v.string())), // Stripe price IDs for different sizes
    stripeRecurringPriceIds: v.optional(v.object({
      monthly: v.optional(v.array(v.string())),
      biweekly: v.optional(v.array(v.string())),
    })),
    // Note: Deposit is now a separate product managed via depositSettings table
  })
    .index("by_service_type", ["serviceType"])
    .index("by_category", ["categoryId"]),

  serviceVehiclePrices: defineTable({
    serviceId: v.id("services"),
    vehicleTypeId: v.id("vehicleTypes"),
    price: v.number(),
    duration: v.number(),
    isAvailable: v.boolean(),
    stripePriceId: v.optional(v.string()),
    stripeRecurringPriceIds: v.optional(
      v.object({
        monthly: v.optional(v.string()),
        biweekly: v.optional(v.string()),
      }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_service", ["serviceId"])
    .index("by_vehicle_type", ["vehicleTypeId"])
    .index("by_service_and_vehicle_type", ["serviceId", "vehicleTypeId"]),

  // Appointments/Bookings
  appointments: defineTable({
    userId: v.id("users"),
    vehicleIds: v.array(v.id("vehicles")),
    serviceIds: v.array(v.id("services")),
    vehicleServices: v.optional(
      v.array(
        v.object({
          vehicleId: v.id("vehicles"),
          serviceIds: v.array(v.id("services")),
        })
      )
    ),
    scheduledDate: v.string(), // ISO date string
    scheduledTime: v.string(), // HH:MM format
    duration: v.number(), // total duration in minutes
    location: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zip: v.string(),
      notes: v.optional(v.string()),
    }),
    status: v.union(
      v.literal("pending"),
      v.literal("confirmed"),
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("rescheduled"),
    ),
    totalPrice: v.number(),
    notes: v.optional(v.string()),
    createdBy: v.id("users"),
    reminderScheduledId: v.optional(v.id("_scheduled_functions")),
    isTest: v.optional(v.boolean()),
    paymentOption: v.optional(
      v.union(
        v.literal("deposit"),
        v.literal("full"),
        v.literal("in_person"),
        v.literal("subscription"),
      ),
    ),
    subscriptionId: v.optional(v.id("subscriptions")),
    petFeeVehicleIds: v.optional(v.array(v.id("vehicles"))),
    travelDistanceMiles: v.optional(v.number()),
    travelFee: v.optional(v.number()),
    beforePhotos: v.optional(
      v.array(
        v.object({
          vehicleId: v.optional(v.id("vehicles")),
          vehicleLabel: v.optional(v.string()),
          key: v.string(),
          fileName: v.string(),
          contentType: v.string(),
          sizeBytes: v.number(),
          uploadedAt: v.number(),
        }),
      ),
    ),
    afterPhotos: v.optional(
      v.array(
        v.object({
          vehicleId: v.optional(v.id("vehicles")),
          vehicleLabel: v.optional(v.string()),
          key: v.string(),
          fileName: v.string(),
          contentType: v.string(),
          sizeBytes: v.number(),
          uploadedAt: v.number(),
        }),
      ),
    ),
  })
    .index("by_user", ["userId"])
    .index("by_date", ["scheduledDate"])
    .index("by_status", ["status"])
    .index("by_subscription", ["subscriptionId"])
    .index("by_subscription_date", ["subscriptionId", "scheduledDate"]),

  appointmentAdjustments: defineTable({
    appointmentId: v.id("appointments"),
    actorId: v.id("users"),
    reason: v.string(),
    oldVehicleIds: v.array(v.id("vehicles")),
    newVehicleIds: v.array(v.id("vehicles")),
    oldServiceIds: v.array(v.id("services")),
    newServiceIds: v.array(v.id("services")),
    oldPetFeeVehicleIds: v.array(v.id("vehicles")),
    newPetFeeVehicleIds: v.array(v.id("vehicles")),
    oldItems: v.array(
      v.object({
        itemType: v.optional(
          v.union(
            v.literal("service"),
            v.literal("subscription"),
            v.literal("pet_fee"),
            v.literal("travel_fee"),
          ),
        ),
        serviceId: v.optional(v.id("services")),
        vehicleId: v.optional(v.id("vehicles")),
        vehicleLabel: v.optional(v.string()),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        serviceName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        totalPrice: v.number(),
      }),
    ),
    newItems: v.array(
      v.object({
        itemType: v.optional(
          v.union(
            v.literal("service"),
            v.literal("subscription"),
            v.literal("pet_fee"),
            v.literal("travel_fee"),
          ),
        ),
        serviceId: v.optional(v.id("services")),
        vehicleId: v.optional(v.id("vehicles")),
        vehicleLabel: v.optional(v.string()),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        serviceName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        totalPrice: v.number(),
      }),
    ),
    priceDelta: v.number(),
    durationDelta: v.number(),
    invoiceAction: v.union(
      v.literal("none"),
      v.literal("updated_open_invoice"),
      v.literal("supplemental_invoice_created"),
      v.literal("manual_credit_required"),
    ),
    invoiceId: v.optional(v.id("invoices")),
    supplementalInvoiceId: v.optional(v.id("invoices")),
    createdAt: v.number(),
  })
    .index("by_appointment", ["appointmentId"])
    .index("by_actor", ["actorId"]),

  bookingDrafts: defineTable({
    sourceUserId: v.optional(v.id("users")),
    customerName: v.string(),
    customerEmail: v.string(),
    customerPhone: v.string(),
    smsOptIn: v.optional(v.boolean()),
    marketingEmails: v.optional(v.boolean()),
    address: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zip: v.string(),
      notes: v.optional(v.string()),
      latitude: v.optional(v.number()),
      longitude: v.optional(v.number()),
    }),
    existingVehicleIds: v.array(v.id("vehicles")),
    existingVehicleServices: v.optional(
      v.array(
        v.object({
          vehicleId: v.id("vehicles"),
          serviceIds: v.array(v.id("services")),
        })
      )
    ),
    draftVehicles: v.array(
      v.object({
        year: v.number(),
        make: v.string(),
        model: v.string(),
        size: v.optional(
          v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
        ),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        classification: v.optional(
          v.object({
            source: v.union(
              v.literal("fuelEconomy"),
              v.literal("vpic"),
              v.literal("manual"),
              v.literal("fallback"),
            ),
            confidence: v.union(
              v.literal("high"),
              v.literal("medium"),
              v.literal("low"),
            ),
            rawCategory: v.optional(v.string()),
            needsAdminReview: v.boolean(),
          }),
        ),
        color: v.optional(v.string()),
        licensePlate: v.optional(v.string()),
        hasPet: v.optional(v.boolean()),
        hasHeavySoil: v.optional(v.boolean()),
        beforePhotos: v.optional(v.array(bookingBeforePhotoValidator)),
        serviceIds: v.optional(v.array(v.id("services"))),
      }),
    ),
    petFeeExistingVehicleIds: v.optional(v.array(v.id("vehicles"))),
    serviceIds: v.array(v.id("services")),
    scheduledDate: v.string(),
    scheduledTime: v.string(),
    duration: v.number(),
    vehicleCount: v.number(),
    vehicleSize: v.union(
      v.literal("small"),
      v.literal("medium"),
      v.literal("large"),
    ),
    totalPrice: v.number(),
    depositAmount: v.number(),
    remainingBalance: v.number(),
    travelDistanceMiles: v.optional(v.number()),
    travelFee: v.optional(v.number()),
    paymentOption: v.union(
      v.literal("deposit"),
      v.literal("full"),
      v.literal("in_person"),
    ),
    couponCode: v.optional(v.string()),
    couponDiscountType: v.optional(
      v.union(v.literal("percent"), v.literal("amount")),
    ),
    couponDiscountValue: v.optional(v.number()),
    giftCardId: v.optional(v.id("giftCards")),
    giftCardAppliedAmount: v.optional(v.number()),
    giftCardReservationId: v.optional(v.id("giftCardRedemptions")),
    giftCardCouponId: v.optional(v.string()),
    giftCardCodeLast4: v.optional(v.string()),
    priceSnapshot: v.array(
      v.object({
        itemType: v.optional(
          v.union(
            v.literal("service"),
            v.literal("subscription"),
            v.literal("pet_fee"),
            v.literal("travel_fee"),
          ),
        ),
        serviceId: v.optional(v.id("services")),
        vehicleId: v.optional(v.id("vehicles")),
        vehicleLabel: v.optional(v.string()),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        serviceName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        totalPrice: v.number(),
      }),
    ),
    subscriptionIntent: v.optional(
      v.object({
        planServiceId: v.id("services"),
        planName: v.string(),
        frequency: v.union(v.literal("monthly"), v.literal("biweekly")),
        enrolledVehicleIndexes: v.array(v.number()),
        petFeeVehicleIndexes: v.array(v.number()),
        basePricePerCycle: v.number(),
        petFeePerCycle: v.number(),
        travelFeePerCycle: v.number(),
        totalPerCycle: v.number(),
        firstMonthTotal: v.number(),
        travelBufferMinutes: v.optional(v.number()),
      }),
    ),
    status: v.union(
      v.literal("draft"),
      v.literal("checkout_open"),
      v.literal("cancelled"),
      v.literal("expired"),
      v.literal("completed"),
      v.literal("converted"),
    ),
    resumeToken: v.string(),
    stripeCheckoutSessionId: v.optional(v.string()),
    stripeCheckoutUrl: v.optional(v.string()),
    stripeCustomerId: v.optional(v.string()),
    holdExpiresAt: v.optional(v.number()),
    holdExpiryScheduledId: v.optional(v.id("_scheduled_functions")),
    abandonedEmailScheduledId: v.optional(v.id("_scheduled_functions")),
    abandonedEmailSentAt: v.optional(v.number()),
    abandonedFollowUpScheduledId: v.optional(v.id("_scheduled_functions")),
    abandonedFollowUpSentAt: v.optional(v.number()),
    recoveryClickedAt: v.optional(v.number()),
    recoveryClickCount: v.optional(v.number()),
    recoverySource: v.optional(v.string()),
    cancelledAt: v.optional(v.number()),
    expiredAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    convertedAt: v.optional(v.number()),
    convertedUserId: v.optional(v.id("users")),
    convertedAppointmentId: v.optional(v.id("appointments")),
    convertedInvoiceId: v.optional(v.id("invoices")),
    convertedSubscriptionId: v.optional(v.id("subscriptions")),
    claimedAt: v.optional(v.number()),
    claimedByClerkUserId: v.optional(v.string()),
    lastActivityAt: v.number(),
  })
    .index("by_resume_token", ["resumeToken"])
    .index("by_status", ["status"])
    .index("by_checkout_session_id", ["stripeCheckoutSessionId"])
    .index("by_source_user", ["sourceUserId"]),

  // Email campaigns for consent-aware abandoned-cart and membership outreach.
  emailCampaigns: defineTable({
    name: v.string(),
    type: v.union(
      v.literal("abandoned_recovery"),
      v.literal("membership_offer"),
      v.literal("custom"),
    ),
    status: v.union(
      v.literal("draft"),
      v.literal("scheduled"),
      v.literal("sending"),
      v.literal("sent"),
      v.literal("cancelled"),
    ),
    templateKey: v.string(),
    subject: v.string(),
    audience: v.object({
      draftIds: v.optional(v.array(v.id("bookingDrafts"))),
      statuses: v.optional(
        v.array(
          v.union(
            v.literal("expired"),
            v.literal("checkout_open"),
            v.literal("cancelled"),
          ),
        ),
      ),
      serviceIds: v.optional(v.array(v.id("services"))),
      createdAfter: v.optional(v.number()),
      createdBefore: v.optional(v.number()),
      onlyMembershipEligible: v.optional(v.boolean()),
    }),
    totalRecipients: v.number(),
    sentCount: v.number(),
    failedCount: v.number(),
    skippedCount: v.number(),
    createdBy: v.id("users"),
    createdAt: v.number(),
    scheduledAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_created", ["createdAt"]),

  emailCampaignRecipients: defineTable({
    campaignId: v.id("emailCampaigns"),
    draftId: v.optional(v.id("bookingDrafts")),
    userId: v.optional(v.id("users")),
    email: v.string(),
    name: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    skipReason: v.optional(v.string()),
    error: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    consent: v.boolean(),
    unsubscribeToken: v.string(),
    metadata: v.optional(
      v.object({
        planName: v.optional(v.string()),
        includedServiceName: v.optional(v.string()),
        vehicleLabel: v.optional(v.string()),
        oneTimePrice: v.optional(v.number()),
        monthlyPrice: v.optional(v.number()),
        savingsPerVisit: v.optional(v.number()),
        annualSavings: v.optional(v.number()),
        resumeUrl: v.optional(v.string()),
        membershipKind: v.optional(
          v.union(v.literal("replacement"), v.literal("after_detail")),
        ),
      }),
    ),
  })
    .index("by_campaign", ["campaignId"])
    .index("by_campaign_and_status", ["campaignId", "status"])
    .index("by_email", ["email"])
    .index("by_unsubscribe_token", ["unsubscribeToken"]),

  emailSuppressions: defineTable({
    email: v.string(),
    reason: v.string(),
    source: v.string(),
    createdAt: v.number(),
  }).index("by_email", ["email"]),

  // Payment Methods
  paymentMethods: defineTable({
    userId: v.id("users"),
    stripePaymentMethodId: v.string(),
    type: v.union(v.literal("card"), v.literal("bank_account")),
    last4: v.string(),
    brand: v.optional(v.string()), // For cards
    isDefault: v.boolean(),
    createdAt: v.string(),
  }).index("by_user", ["userId"]),

  // Invoices
  invoices: defineTable({
    appointmentId: v.id("appointments"),
    userId: v.id("users"),
    invoiceNumber: v.string(),
    items: v.array(
      v.object({
        itemType: v.optional(
          v.union(
            v.literal("service"),
            v.literal("subscription"),
            v.literal("pet_fee"),
            v.literal("travel_fee"),
          ),
        ),
        serviceId: v.optional(v.id("services")),
        vehicleId: v.optional(v.id("vehicles")),
        vehicleLabel: v.optional(v.string()),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        serviceName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        totalPrice: v.number(),
      }),
    ),
    subtotal: v.number(),
    tax: v.number(),
    total: v.number(),
    status: v.union(
      v.literal("draft"),
      v.literal("sent"),
      v.literal("paid"),
      v.literal("overdue"),
    ),
    dueDate: v.string(),
    paidDate: v.optional(v.string()),
    stripePaymentIntentId: v.optional(v.string()),
    stripeInvoiceId: v.optional(v.string()),
    stripeInvoiceUrl: v.optional(v.string()),
    paymentMethodId: v.optional(v.id("paymentMethods")),
    notes: v.optional(v.string()),
    invoiceGenerationError: v.optional(v.string()),
    // Deposit fields
    depositAmount: v.optional(v.number()), // $50 × vehicle count
    depositPaid: v.optional(v.boolean()), // true when deposit charged
    depositPaymentIntentId: v.optional(v.string()), // Stripe payment intent ID for deposit
    remainingBalance: v.optional(v.number()), // total - depositAmount
    finalPaymentIntentId: v.optional(v.string()), // Stripe payment intent ID for final payment
    paymentOption: v.optional(
      v.union(
        v.literal("deposit"),
        v.literal("full"),
        v.literal("in_person"),
        v.literal("subscription"),
      ),
    ),
    remainingBalanceCollectionMethod: v.optional(
      v.union(v.literal("send_invoice"), v.literal("charge_automatically")),
    ),
    couponCode: v.optional(v.string()),
    discountAmount: v.optional(v.number()),
    giftCardApplied: v.optional(v.number()),
    giftCardIds: v.optional(v.array(v.id("giftCards"))),
    giftCardReservationId: v.optional(v.id("giftCardRedemptions")),
  })
    .index("by_user", ["userId"])
    .index("by_appointment", ["appointmentId"])
    .index("by_status", ["status"])
    .index("by_invoice_number", ["invoiceNumber"])
    .index("by_stripe_invoice_id", ["stripeInvoiceId"]),

  // Gift cards and store credit. The balance is the authoritative stored-value
  // ledger; Stripe is only used for the purchase charge and redemption discounts.
  giftCards: defineTable({
    code: v.string(),
    codeNormalized: v.string(),
    codeLast4: v.string(),
    pin: v.optional(v.string()),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("active"),
      v.literal("depleted"),
      v.literal("voided"),
    ),
    amount: v.number(),
    balance: v.number(),
    reservedBalance: v.number(),
    currency: v.literal("usd"),
    deliveryMethod: v.union(
      v.literal("self"),
      v.literal("email"),
      v.literal("print"),
    ),
    source: v.union(
      v.literal("purchase"),
      v.literal("admin_sale"),
      v.literal("admin_credit"),
    ),
    paymentMethod: v.union(
      v.literal("stripe"),
      v.literal("cash"),
      v.literal("comp"),
    ),
    purchaserUserId: v.optional(v.id("users")),
    purchaserName: v.string(),
    purchaserEmail: v.optional(v.string()),
    purchaserAddress: v.optional(
      v.object({
        line1: v.string(),
        line2: v.optional(v.string()),
        city: v.string(),
        state: v.string(),
        postalCode: v.string(),
        country: v.string(),
      }),
    ),
    recipientName: v.optional(v.string()),
    recipientEmail: v.optional(v.string()),
    message: v.optional(v.string()),
    stripeCheckoutSessionId: v.optional(v.string()),
    stripePaymentIntentId: v.optional(v.string()),
    stripeCustomerId: v.optional(v.string()),
    claimedByUserId: v.optional(v.id("users")),
    claimedAt: v.optional(v.number()),
    claimToken: v.optional(v.string()),
    claimTokenExpiresAt: v.optional(v.number()),
    accessToken: v.string(),
    issuedAt: v.optional(v.number()),
    lastFinancialActivityAt: v.optional(v.number()),
    deliveryEmailSentAt: v.optional(v.number()),
    receiptEmailSentAt: v.optional(v.number()),
    lastSentAt: v.optional(v.number()),
    voidedAt: v.optional(v.number()),
    voidReason: v.optional(v.string()),
    refundedAt: v.optional(v.number()),
    refundAmount: v.optional(v.number()),
    refundPendingAmount: v.optional(v.number()),
    createdByUserId: v.optional(v.id("users")),
    notes: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_code_normalized", ["codeNormalized"])
    .index("by_access_token", ["accessToken"])
    .index("by_claim_token", ["claimToken"])
    .index("by_status", ["status"])
    .index("by_purchaser_email", ["purchaserEmail"])
    .index("by_recipient_email", ["recipientEmail"])
    .index("by_purchaser_user", ["purchaserUserId"])
    .index("by_claimed_by_user", ["claimedByUserId"])
    .index("by_stripe_checkout_session", ["stripeCheckoutSessionId"])
    .index("by_stripe_payment_intent", ["stripePaymentIntentId"]),

  giftCardTransactions: defineTable({
    giftCardId: v.id("giftCards"),
    type: v.union(
      v.literal("issue"),
      v.literal("reserve"),
      v.literal("release"),
      v.literal("redeem"),
      v.literal("refund"),
      v.literal("adjust"),
      v.literal("void"),
      v.literal("breakage"),
      v.literal("escheatment"),
    ),
    amount: v.number(),
    balanceBefore: v.number(),
    balanceAfter: v.number(),
    orderType: v.optional(
      v.union(
        v.literal("booking"),
        v.literal("invoice"),
        v.literal("admin"),
      ),
    ),
    orderId: v.optional(v.string()),
    userId: v.optional(v.id("users")),
    actorUserId: v.optional(v.id("users")),
    note: v.optional(v.string()),
    externalReference: v.optional(v.string()),
    stripeCouponId: v.optional(v.string()),
    stripeCheckoutSessionId: v.optional(v.string()),
    stripePaymentIntentId: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_gift_card", ["giftCardId"])
    .index("by_user", ["userId"])
    .index("by_order", ["orderId"])
    .index("by_stripe_session", ["stripeCheckoutSessionId"]),

  giftCardRedemptions: defineTable({
    giftCardId: v.id("giftCards"),
    amount: v.number(),
    status: v.union(
      v.literal("pending"),
      v.literal("captured"),
      v.literal("released"),
    ),
    orderType: v.union(v.literal("booking"), v.literal("invoice")),
    orderId: v.string(),
    stripeCheckoutSessionId: v.optional(v.string()),
    stripeCouponId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_gift_card", ["giftCardId"])
    .index("by_gift_card_status", ["giftCardId", "status"])
    .index("by_order", ["orderId"])
    .index("by_session", ["stripeCheckoutSessionId"])
    .index("by_status", ["status"]),

  // Recurring Subscriptions
  subscriptions: defineTable({
    userId: v.id("users"),
    stripeSubscriptionId: v.optional(v.string()),
    stripeCheckoutSessionId: v.optional(v.string()),
    serviceIds: v.array(v.id("services")),
    vehicleIds: v.array(v.id("vehicles")),
    frequency: v.union(v.literal("biweekly"), v.literal("monthly")),
    preferredDayOfWeek: v.number(), // 0-6
    preferredTime: v.string(), // HH:MM
    location: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zip: v.string(),
      notes: v.optional(v.string()),
    }),
    totalPrice: v.number(),
    planServiceId: v.optional(v.id("services")),
    vehiclePricingSnapshot: v.optional(v.array(v.object({
      vehicleId: v.id("vehicles"), year: v.number(), make: v.string(), model: v.string(),
      vehicleTypeId: v.optional(v.id("vehicleTypes")), vehicleTypeName: v.string(),
      serviceId: v.id("services"), unitPrice: v.number(), capturedAt: v.number(),
    }))),
    rateCorrections: v.optional(v.array(v.object({
      correctedAt: v.number(), oldPrice: v.number(), newPrice: v.number(),
      vehicleId: v.id("vehicles"), vehicleTypeId: v.id("vehicleTypes"),
      stripePriceId: v.string(), reason: v.string(),
    }))),
    basePricePerCycle: v.optional(v.number()),
    petFeePerCycle: v.optional(v.number()),
    travelFeePerCycle: v.optional(v.number()),
    petFeeVehicleIds: v.optional(v.array(v.id("vehicles"))),
    travelBufferMinutes: v.optional(v.number()),
    startDate: v.optional(v.string()),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("active"),
      v.literal("paused"),
      v.literal("cancelled"),
      v.literal("past_due"),
    ),
    nextScheduledDate: v.optional(v.string()),
    lastAppointmentId: v.optional(v.id("appointments")),
    lastRenewalStripeInvoiceId: v.optional(v.string()),
    notes: v.optional(v.string()),
    createdBy: v.id("users"),
    isTest: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status"])
    .index("by_stripe_subscription_id", ["stripeSubscriptionId"]),

  // Reviews
  reviews: defineTable({
    userId: v.id("users"),
    appointmentId: v.id("appointments"),
    rating: v.number(), // 1-5 stars
    comment: v.optional(v.string()),
    isPublic: v.boolean(),
    reviewDate: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_appointment", ["appointmentId"]),

  // Chat messages
  chatMessages: defineTable({
    appointmentId: v.optional(v.id("appointments")),
    userId: v.id("users"),
    senderId: v.id("users"),
    senderType: v.union(v.literal("client"), v.literal("admin")),
    message: v.string(),
    messageType: v.union(
      v.literal("text"),
      v.literal("image"),
      v.literal("system"),
    ),
    isRead: v.boolean(),
  })
    .index("by_user", ["userId"])
    .index("by_appointment", ["appointmentId"]),

  // Business availability
  availability: defineTable({
    dayOfWeek: v.number(), // 0-6 (Sunday-Saturday)
    startTime: v.string(), // HH:MM format
    endTime: v.string(), // HH:MM format
    isActive: v.boolean(),
  }),

  // Time off / blocked times
  timeBlocks: defineTable({
    date: v.string(), // ISO date string
    startTime: v.string(),
    endTime: v.string(),
    reason: v.string(),
    type: v.union(
      v.literal("time_off"),
      v.literal("maintenance"),
      v.literal("other"),
    ),
    createdBy: v.id("users"),
  }).index("by_date", ["date"]),

  tripLogs: defineTable({
    source: v.union(v.literal("manual"), v.literal("appointment")),
    appointmentId: v.optional(v.id("appointments")),
    userId: v.optional(v.id("users")),
    requiredForAppointment: v.boolean(),
    status: v.union(v.literal("draft"), v.literal("completed")),
    logDate: v.string(), // ISO date string
    businessPurpose: v.string(),
    start: tripLogLocationValidator,
    stops: v.array(tripLogLocationValidator),
    radarMiles: v.optional(v.number()),
    finalMiles: v.optional(v.number()),
    mileageSource: v.union(
      v.literal("radar"),
      v.literal("manual_override"),
      v.literal("manual"),
    ),
    mileageOverrideReason: v.optional(v.string()),
    routeArtifactKey: v.optional(v.string()),
    routeComputedAt: v.optional(v.number()),
    routeGeoJson: v.optional(
      v.object({
        type: v.literal("LineString"),
        coordinates: v.array(v.array(v.number())),
      }),
    ),
    expenseTotalCents: v.number(),
    createdBy: v.id("users"),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_log_date", ["logDate"])
    .index("by_status", ["status"])
    .index("by_source", ["source"])
    .index("by_appointment", ["appointmentId"])
    .index("by_required_and_status", ["requiredForAppointment", "status"])
    .index("by_date_and_status", ["logDate", "status"]),

  tripLogExpenses: defineTable({
    tripLogId: v.id("tripLogs"),
    incurredDate: v.string(), // ISO date string
    category: v.string(),
    amountCents: v.number(),
    merchant: v.optional(v.string()),
    notes: v.optional(v.string()),
    receipts: v.array(
      v.object({
        key: v.string(),
        fileName: v.string(),
        contentType: v.string(),
        sizeBytes: v.number(),
        uploadedAt: v.number(),
      }),
    ),
  })
    .index("by_trip_log", ["tripLogId"])
    .index("by_incurred_date", ["incurredDate"])
    .index("by_trip_log_and_date", ["tripLogId", "incurredDate"]),

  webhookEvents: defineTable({
    source: v.union(
      v.literal("stripe"),
      v.literal("clerk"),
      v.literal("auth"),
    ),
    level: v.union(
      v.literal("info"),
      v.literal("warn"),
      v.literal("error"),
    ),
    eventType: v.string(),
    eventId: v.optional(v.string()),
    message: v.string(),
    stripeObjectId: v.optional(v.string()),
    checkoutSessionId: v.optional(v.string()),
    invoiceId: v.optional(v.id("invoices")),
    appointmentId: v.optional(v.id("appointments")),
    userId: v.optional(v.id("users")),
    clerkUserId: v.optional(v.string()),
    actionResult: v.optional(
      v.union(
        v.literal("linked"),
        v.literal("invited"),
        v.literal("skipped"),
        v.literal("failed"),
        v.literal("ignored"),
      ),
    ),
    details: v.optional(v.string()),
  })
    .index("by_source", ["source"])
    .index("by_level", ["level"]),

  notificationDispatches: defineTable({
    dedupeKey: v.string(),
    event: notificationEventValidator,
    channel: v.union(v.literal("email"), v.literal("sms")),
    recipientType: v.union(v.literal("admin"), v.literal("customer")),
    recipient: v.string(),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("canceled"),
    ),
    userId: v.optional(v.id("users")),
    appointmentId: v.optional(v.id("appointments")),
    invoiceId: v.optional(v.id("invoices")),
    reviewId: v.optional(v.id("reviews")),
    subscriptionId: v.optional(v.id("subscriptions")),
    tripLogId: v.optional(v.id("tripLogs")),
    transition: v.optional(v.string()),
    dedupeContext: v.optional(v.string()),
    scheduleFingerprint: v.optional(v.string()),
    checkoutUrl: v.optional(v.string()),
    failureReason: v.optional(v.string()),
    workId: v.optional(v.string()),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_dedupe_key", ["dedupeKey"]),

  outOfAreaLeads: defineTable({
    email: v.string(),
    address: v.string(),
    latitude: v.optional(v.number()),
    longitude: v.optional(v.number()),
    createdAt: v.number(),
  }),

  outOfAreaRequests: defineTable({
    customerName: v.string(),
    customerEmail: v.string(),
    customerPhone: v.string(),
    smsOptIn: v.optional(v.boolean()),
    address: v.object({
      street: v.string(),
      city: v.string(),
      state: v.string(),
      zip: v.string(),
      notes: v.optional(v.string()),
      latitude: v.optional(v.number()),
      longitude: v.optional(v.number()),
    }),
    scheduledDate: v.optional(v.string()),
    scheduledTime: v.optional(v.string()),
    vehicle: v.optional(
      v.object({
        year: v.optional(v.number()),
        make: v.optional(v.string()),
        model: v.optional(v.string()),
        size: v.optional(
          v.union(v.literal("small"), v.literal("medium"), v.literal("large")),
        ),
        vehicleTypeId: v.optional(v.id("vehicleTypes")),
        vehicleTypeName: v.optional(v.string()),
        classification: v.optional(
          v.object({
            source: v.union(
              v.literal("fuelEconomy"),
              v.literal("vpic"),
              v.literal("manual"),
              v.literal("fallback"),
            ),
            confidence: v.union(
              v.literal("high"),
              v.literal("medium"),
              v.literal("low"),
            ),
            rawCategory: v.optional(v.string()),
            needsAdminReview: v.boolean(),
          }),
        ),
        color: v.optional(v.string()),
        licensePlate: v.optional(v.string()),
        hasPet: v.optional(v.boolean()),
        hasHeavySoil: v.optional(v.boolean()),
      }),
    ),
    estimatedDistanceMiles: v.optional(v.number()),
    estimatedTravelFee: v.optional(v.number()),
    status: v.union(
      v.literal("new"),
      v.literal("reviewing"),
      v.literal("contacted"),
      v.literal("approved"),
      v.literal("declined"),
      v.literal("notified"),
    ),
    adminNotes: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status", ["status"])
    .index("by_created_at", ["createdAt"]),

  bookingClaims: defineTable({
    token: v.string(),
    appointmentId: v.id("appointments"),
    userId: v.id("users"),
    email: v.string(),
    createdAt: v.number(),
    expiresAt: v.number(),
    claimedAt: v.optional(v.number()),
    claimedByUserId: v.optional(v.id("users")),
    claimedByClerkUserId: v.optional(v.string()),
  }).index("by_token", ["token"]),
});

export default schema;
