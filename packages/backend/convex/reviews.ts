import { query, mutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { getUserIdFromIdentity, requireAdmin, isAdmin } from "./auth";
import { internal } from "./_generated/api";
import { assertRateLimit } from "./rateLimiter";

function shouldScheduleNotificationJobs(): boolean {
  return process.env.CONVEX_TEST !== "true" && process.env.NODE_ENV !== "test";
}

// Get all reviews for admin (with customer and appointment details)
export const listForAdmin = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("reviews"),
      _creationTime: v.number(),
      userId: v.id("users"),
      appointmentId: v.id("appointments"),
      rating: v.number(),
      comment: v.optional(v.string()),
      isPublic: v.boolean(),
      reviewDate: v.string(),
      customerName: v.string(),
      customerEmail: v.string(),
      appointmentDate: v.union(v.string(), v.null()),
      services: v.array(
        v.object({
          _id: v.id("services"),
          _creationTime: v.number(),
          name: v.string(),
          description: v.string(),
          basePrice: v.number(),
          basePriceSmall: v.optional(v.number()),
          basePriceMedium: v.optional(v.number()),
          basePriceLarge: v.optional(v.number()),
          duration: v.number(),
          serviceType: v.optional(
            v.union(
              v.literal("standard"),
              v.literal("subscription"),
              v.literal("addon"),
            ),
          ),
          categoryId: v.optional(v.id("serviceCategories")),
          includedServiceIds: v.optional(v.array(v.id("services"))),
          isActive: v.boolean(),
          features: v.optional(v.array(v.string())),
          icon: v.optional(v.string()),
          stripeProductId: v.optional(v.string()),
          stripePriceIds: v.optional(v.array(v.string())),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const reviews = await ctx.db.query("reviews").collect();

    // Enrich reviews with customer and appointment details
    const enrichedReviews = await Promise.all(
      reviews.map(async (review) => {
        const user = await ctx.db.get(review.userId);
        const appointment = await ctx.db.get(review.appointmentId);

        const services = appointment
          ? await Promise.all(
              appointment.serviceIds.map((id) => ctx.db.get(id)),
            )
          : [];

        return {
          ...review,
          customerName: user?.name || "Unknown Customer",
          customerEmail: user?.email || "",
          appointmentDate: appointment?.scheduledDate || null,
          services: services.filter((s) => s !== null),
        };
      }),
    );

    return enrichedReviews.sort((a, b) => {
      const dateA = new Date(a.reviewDate).getTime();
      const dateB = new Date(b.reviewDate).getTime();
      return dateB - dateA; // Most recent first
    });
  },
});

// Get all reviews
export const list = query({
  args: {
    isPublic: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db.query("reviews");

    const reviews = await query.collect();

    if (args.isPublic !== undefined) {
      return reviews.filter((review) => review.isPublic === args.isPublic);
    }

    return reviews;
  },
});

// Get reviews for a user
export const getByUser = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const authUserId = await getUserIdFromIdentity(ctx);
    if (!authUserId) throw new Error("Not authenticated");

    // Users can only see their own reviews, admins can see all
    const isAdminUser = await isAdmin(ctx);
    if (!isAdminUser && authUserId !== args.userId) {
      throw new Error("Access denied");
    }

    return await ctx.db
      .query("reviews")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

// Get user's reviews with appointment details
export const getUserReviewsWithDetails = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserIdFromIdentity(ctx);
    if (!userId) throw new Error("Not authenticated");

    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    // Join with appointment and service details
    const enrichedReviews = await Promise.all(
      reviews.map(async (review) => {
        const appointment = await ctx.db.get(review.appointmentId);
        if (!appointment) return null;

        const services = await Promise.all(
          appointment.serviceIds.map((id) => ctx.db.get(id)),
        );
        const vehicles = await Promise.all(
          appointment.vehicleIds.map((id) => ctx.db.get(id)),
        );

        return {
          ...review,
          appointment: {
            ...appointment,
            services: services.filter((s) => s !== null),
            vehicles: vehicles.filter((v) => v !== null),
          },
        };
      }),
    );

    return enrichedReviews.filter((r) => r !== null);
  },
});

// Get count of pending reviews (completed appointments without reviews)
export const getPendingReviewsCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const userId = await getUserIdFromIdentity(ctx);
    if (!userId) return 0;

    // Get all completed appointments for this user
    const completedAppointments = await ctx.db
      .query("appointments")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("status"), "completed"))
      .collect();

    // Get existing reviews
    const existingReviews = await ctx.db
      .query("reviews")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const reviewedAppointmentIds = new Set(
      existingReviews.map((r) => r.appointmentId),
    );

    // Filter out appointments that already have reviews
    const pendingAppointments = completedAppointments.filter(
      (apt) => !reviewedAppointmentIds.has(apt._id),
    );

    return pendingAppointments.length;
  },
});

// Get count of new reviews (last 7 days, admin only)
export const getNewReviewsCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const reviews = await ctx.db
      .query("reviews")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", sevenDaysAgo))
      .collect();

    return reviews.length;
  },
});

// Get pending reviews (completed appointments without reviews)
export const getPendingReviews = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getUserIdFromIdentity(ctx);
    if (!userId) throw new Error("Not authenticated");

    // Get all completed appointments for this user
    const completedAppointments = await ctx.db
      .query("appointments")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("status"), "completed"))
      .collect();

    // Get existing reviews
    const existingReviews = await ctx.db
      .query("reviews")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const reviewedAppointmentIds = new Set(
      existingReviews.map((r) => r.appointmentId),
    );

    // Filter out appointments that already have reviews
    const pendingAppointments = completedAppointments.filter(
      (apt) => !reviewedAppointmentIds.has(apt._id),
    );

    // Join with service and vehicle details
    const enrichedPending = await Promise.all(
      pendingAppointments.map(async (appointment) => {
        const services = await Promise.all(
          appointment.serviceIds.map((id) => ctx.db.get(id)),
        );
        const vehicles = await Promise.all(
          appointment.vehicleIds.map((id) => ctx.db.get(id)),
        );

        return {
          ...appointment,
          services: services.filter((s) => s !== null),
          vehicles: vehicles.filter((v) => v !== null),
        };
      }),
    );

    return enrichedPending;
  },
});

// Request review (creates a system message)
export const requestReview = mutation({
  args: {
    appointmentId: v.id("appointments"),
  },
  handler: async (ctx, args) => {
    const userId = await getUserIdFromIdentity(ctx);
    if (!userId) throw new Error("Not authenticated");

    const appointment = await ctx.db.get(args.appointmentId);
    if (!appointment) throw new Error("Appointment not found");

    // Send a chat message requesting review
    await ctx.db.insert("chatMessages", {
      userId: appointment.userId,
      appointmentId: args.appointmentId,
      senderId: userId,
      senderType: "admin",
      message:
        "Thank you for choosing RiverCityMD! We'd love to hear about your experience. Please leave us a review when you have a moment.",
      messageType: "system",
      isRead: false,
    });

    return true;
  },
});

// Internal query to get review by ID (for use by internal actions)
export const getByIdInternal = internalQuery({
  args: { reviewId: v.id("reviews") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.reviewId);
  },
});

// Submit review (would typically be called by client)
export const submit = mutation({
  args: {
    appointmentId: v.id("appointments"),
    rating: v.number(),
    comment: v.optional(v.string()),
    isPublic: v.boolean(),
  },
  handler: async (ctx, args) => {
    await assertRateLimit(ctx, "reviewSubmitByAppointment", {
      key: String(args.appointmentId),
      message: "We already received recent review activity for this appointment.",
    });

    const appointment = await ctx.db.get(args.appointmentId);
    if (!appointment) throw new Error("Appointment not found");

    const reviewId = await ctx.db.insert("reviews", {
      userId: appointment.userId,
      appointmentId: args.appointmentId,
      rating: args.rating,
      comment: args.comment,
      isPublic: args.isPublic,
      reviewDate: new Date().toISOString(),
    });

    // Send admin notification email (schedule action to avoid blocking)
    if (shouldScheduleNotificationJobs()) {
      await ctx.scheduler.runAfter(
        0,
        internal.notifications.queueReviewSubmitted,
        {
          reviewId,
        },
      );
    }

    return reviewId;
  },
});
