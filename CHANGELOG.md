# Changelog

All notable changes to the River City Mobile Detailing project are documented in this file, structured by releases and version numbers derived from the repository's git commit history.

## [v0.1.12] - 2026-12-26
### Changed
- Redesign the native admin app in an iOS-native style: Liquid Glass tabs with a stack per tab, large titles, grouped lists and native sheets.
- Native Overview: a "Next up" card with countdown, directions and same-day jobs, a week strip, and month revenue with a six-month curve.
- Native appointment page: customer, time window, address, next-step button and quick actions in one top card; rows that name their action; folding Billing, Photos and Adjustments.
- Native Customers: sorting, filters and a summary strip, plus a customer page with contact actions, vehicles, appointments and invoices.
- Native Services: rows that cannot overlap and one editor with the web editor's fields (price and time per vehicle type, booking role, category, rules, plans, features, included services).
- Native Settings: rows that show current values and open focused sheets, with native time and date pickers for hours and time off.
- Native Adjust work: live new total with price and time change, a change list with Undo all, vehicle and pet hair toggles, folded package, upgrades and add-ons, quick reasons and a confirm step.
- Native booking: one-step first run that opens the first booking; order is where, car, detail, when, review so open times match the job length; folding package step; inline time grid; a short review with one "Book it" button; optional sales tax line (`EXPO_PUBLIC_SALES_TAX_ENABLED`).

### Fixed
- Native customer Profile tabs crashing with "Couldn't find a navigation context".
- Native booking vehicle condition switches rendering as empty cards.
- Native invoices: paid invoices no longer show a balance due; dates fall back to paid or due date; plain payment error messages; customer names on admin invoices.
- Checkout replaces a saved Stripe customer that no longer exists in Stripe instead of failing with "No such customer".
- Native booking: a gift card counts against what is charged today, prices keep their cents, and Adjust work waits for the new price before Apply.

## [v0.1.11] - 2026-12-23
### Added
- Dedicated `1200x630` front-and-back gift card Open Graph image (`/og-gift-cards.png`) and route-specific Open Graph, Twitter, and canonical metadata for `/gift-cards`.

## [v0.1.10] - 2026-12-15
### Fixed
- Show appointment dates in the local calendar day on the admin Overview "Upcoming Appointments" list and customer Reviews (they were one day early).
- Show each booking payment option's own amount ("Pay Full Price Now" showed the deposit).
- Run the `confirmBookingCheckout` fallback on the web booking success page so a slow or missing Stripe webhook no longer leaves signed-in customers stuck on "Finishing your booking...".
- Fix the booking claim page dropping its redirect, which left signed-in customers on "Attaching your booking..." after the booking was already attached.
- Stop flagging "Please select a time" as soon as a date is picked, and clear it when a time is chosen.
- Reuse the customer's matching saved vehicle at checkout instead of creating a duplicate.
- Stack the admin Appointments and Customers page headers on phones so the buttons no longer overlap the title.

### Changed
- Restyle the customer dashboard gift card wallet balance card to match the real black-and-gold gift card.

## [v0.1.9] - 2026-12-15
### Fixed
- Compute future weekday dates dynamically in `packages/backend/convex/subscriptions.test.ts` so subscription tests remain deterministic over time.
- Align Expo SDK 57 patch versions in `apps/native/package.json` to satisfy `expo install --check`.

## [v0.1.8] - 2026-12-15
### Added
- Native Gift Card visual with Reanimated 3D flip and haptic feedback (`GiftCardVisual`).
- Native customer Gift Card Wallet (`/(tabs)/profile/gift-cards`) with auto-claim, code + PIN redemption, code reveal, activity ledger, and print links, plus deep-link claim route (`/gift-cards/claim`).
- Gift card code and PIN redemption in native online booking checkout (`/book`), including full-coverage gift card booking completion.
- Native Admin Gift Cards management (`/(admin)/gift-cards`) with stats, search/filter, Stripe link & cash selling, resend email, balance adjustment, customer assignment, and voiding, plus gift card redemption on admin invoices (`/(admin)/payments`).
- Interactive Admin Trip Logs workflow on mobile (`/(admin)/logs`) with draft mileage/purpose editing, expense lines, photo receipt uploads, and complete/reopen actions.
- Admin Notification preferences (email, SMS, marketing, and recipient lists) and Blocked Times / Time Off management in mobile Business Settings (`/(admin)/settings`).
- Mobile Admin field parity: on-site Work Adjustments (preview, apply, history), Travel Fee editing, Retry Stripe Invoice generation, and appointment deletion (`/(admin)/appointments`); Create/Delete services (`/(admin)/services`); Admin Resend Checkout Link & Customer Cancel/Reschedule Start Date on subscriptions; Before-Photo uploads & Out-of-Area Request submission in native `/book`; In-App Gift Card Purchase, Dormancy Write-Off/Reinstate, and YTD Liability Reconciliation; Manual Trip Log creation, Route Calculation, Monthly CSV export, and Completed Appointment backfill; and Admin Campaigns & Abandoned Booking Recovery (`/(admin)/campaigns`).

## [v0.1.7] - 2026-11-19
### Fixed
- Offer provider-backed similar model spellings in web and mobile vehicle lookup, preserving numeric identifiers and requiring the customer to choose a model before classification.
- Resolve the owner-confirmed 2014 Lexus GS 350 record as Car with an audited identity correction.

## [v0.1.6] - 2026-11-19
### Fixed
- Bring mobile vehicle lookup, onboarding, garage, and booking to the same trim search and category requirements as web; discard stale responses and preserve customer category selections.
- Support model/body choices for trim-only and free-form searches across makes, including commercial cab/chassis; match canonical vehicle models across punctuation and drivetrain variants; require category agreement and use typed vPIC evidence for heavy-duty vehicles.
- Preserve gift recipients when a signed-in purchaser sends a card; restrict checkout return origins, persist PIN attempt limits, and prevent unpaid balance activation.
- Redirect the production hosting alias to the Clerk-authorized domain and require verified roles for admin routing.
### Added
- Guarded vehicle reconciliation with before-image audit records and a documented review of all affected production vehicle inputs; support cited manufacturer evidence, clear spelling repairs, and confirmation of an unchanged manual category.

## [v0.1.5] - 2026-11-19
### Fixed
- Correct existing club rates whose original Stripe checkout product was archived by using an idempotent active replacement, preserving tax treatment, billing dates, and paid history.

## [v0.1.4] - 2026-11-18
### Fixed
- Use vehicle category prices consistently for Maintenance Club enrollment and require a category when legacy sizes cannot identify the rate.
- Show the actual upcoming club appointment and keep monthly visits within the next calendar month, preserving the original day where possible.
- Replace manual vehicle sizes with category selection, accept multiword makes, canonicalize lookup casing, and discard stale web lookup responses.
- Allow Google OAuth callbacks to finish and route authenticated users with missing backend tokens to onboarding instead of restarting sign-in.
- Apply gift card purchase refunds incrementally, freeze new spending during purchase refunds while safely settling existing checkouts, and make invoice-credit retries idempotent.

- Capture and display the vehicle, category, and per-cycle rate at enrollment; provide verified future-only Stripe rate corrections with an audit trail and preserve paid invoices.
- Ensure refunded gift card holds without checkout sessions automatically settle after expiry.

### Changed
- Align Expo SDK 57 patch dependencies with its compatibility requirements so native verification can pass.

## [Unreleased]
### Added
- **Gift Card Email Previews**: Added React Email previews for the recipient gift card email, purchaser receipt, and admin sale notification.
- **Gift Card Dormancy and Escheatment Controls**: Added financial-activity tracking, purchaser billing-address capture, a dormant/unclaimed review with CSV export, manual breakage and escheatment write-offs with audit references, card reinstatement, and a liability reconciliation report with ledger CSV export. Cards still never expire and breakage is never recognized automatically.
- **Gift Cards and Store Credit**: Added a Stripe-powered gift card storefront with $100–$500 presets and custom $100 increments, email or print-at-home delivery, a claimable digital wallet, a 3D flip card, optional 4-digit PINs, and a Convex balance ledger. Customers can redeem credit on booking deposits/full payments, admins can sell cards by payment link or cash, track outstanding liability, resend delivery, assign cards, apply credit to invoices, adjust balances, and void cards.
- **Mobile Parity Completion**: The Expo app now manages Stripe coupons and Maintenance Club subscriptions, applies invoice discounts and reissues deposit invoices, edits and reschedules appointments, attaches before/after service photos, edits business hours and per-vehicle-type pricing, resumes abandoned checkout or claims a converted booking, registers for push notifications, and shows an offline banner with booking guards.
- **Mobile Production Parity**: The Expo app now captures email marketing consent in booking and onboarding, supports Maintenance Club subscription checkout and promo codes, submits reviews, exposes marketing preferences, and includes editable admin settings, invoice status actions, customer detail/notes, service pricing edits, and a business analytics screen.
- **Mobile Native UI Pass**: Added liquid-glass surfaces with blur/solid fallbacks, native tab minimization and tinting, Expo UI switches, press feedback with haptics, and native-feeling modals and forms.
- **Mobile Release Readiness**: Added the EAS project link and build profiles, a 1024px app icon, branded splash and Android adaptive icons, aligned Expo SDK 57 dependencies, moved `expo-dev-client` to dev dependencies, and added a native CI workflow that typechecks and exports the iOS bundle.
- **Email Marketing Consent**: Added an optional email marketing opt-in to the booking flow and onboarding, stored with the booking draft and carried to the customer profile on conversion.
- **Win-Back Email Preview**: Added a Club-first win-back email template and an admin audience preview for lapsed customers and older abandoned carts, with consent, suppression, active-membership, and upcoming-appointment exclusions.
- **Abandoned Booking Recovery Campaigns**: Added a consent-aware membership campaign system with audience preview, test sends, batched delivery, per-recipient tracking, campaign history, and a public unsubscribe flow. The admin abandoned-checkout table now supports selection, service filtering, CSV export, per-row recovery sends, and bulk Maintenance Club offers.
- **Campaign Scheduling**: Membership campaigns can be scheduled for the next 9:00 AM or a custom local time instead of sending immediately. A Convex cron checks every 5 minutes for due campaigns, and scheduled campaigns can be sent now or cancelled from the admin campaign history.
- **Automatic Maintenance Refresh Recovery**: A daily sweep finds expired Maintenance Refresh drafts that never received a recovery email, deduplicates by customer email, and queues the recovery email for the next 9:00 AM Central with a 24-hour follow-up.
- **Targeted Recovery Queue**: Added an internal action to queue the transactional recovery email and 24-hour follow-up for a specific list of expired drafts at the next 9:00 AM Central, so recent genuine abandoners across any service can be recovered without broadening the automatic Maintenance Refresh sweep.
- **Maintenance Club Booking Upsell**: Added a Maintenance Club step before checkout that replaces the one-time Maintenance Refresh with the member price, includes pet and travel fees in the recurring amount, hides the deposit option, saves the card, and starts the recurring Stripe membership on the next cycle while keeping the guest claim flow.
- **Semi Vehicle Pricing**: Added a Semi vehicle type, heavy-truck make classification, and legacy-size pricing fallback so semi-specific services appear for Freightliner, Kenworth, Peterbilt, Mack, Western Star, International, Hino, and Scania vehicles while regular large-vehicle services remain available.
- **Dashboard Subscription Filters**: Added All, Active, and Cancelled tabs to the customer dashboard subscriptions page, with per-tab counts and empty states so cancelled plans no longer mix with open subscriptions.
- **Subscription Payment Lifecycle**: Added start-date billing anchors, reusable customer checkout, customer pay/decline/cancel actions, and an inline admin flow for creating a new customer before issuing a subscription.
- **Subscription Pay-at-Checkout**: Charge the first subscription payment immediately on a full payment-style Stripe Checkout (product, amount, business name), bill recurring cycles from the payment date, and let the admin or customer pick the availability-validated service date and time that books the first appointment (conflicts land in the admin booking list as pending for rescheduling).
- **Subscription Scheduling Parity**: Match the `/book` Step 1 experience in the subscription payment flow — date picker, availability-backed time dropdown, and validated address search with manual fallback — and pre-schedule the next service visit one cycle ahead: each payment confirms the current cycle and plans the following one, and cancelling the subscription cancels future scheduled visits.

### Fixed
- **Gift Card Card Layout**: Keep the enlarged logo from pushing the price and footer outside the smaller landing-page card by using explicit logo size variants and clearing the image’s intrinsic min-height.
- **Gift Card Public Access**: Allow the public gift card storefront, claim, success, and tokenized print pages through Clerk so logged-out buyers can purchase and recipients can open claim links; dashboard and admin gift card routes remain protected.
- **Gift Card Landing Flow**: The landing section now selects preset or custom amounts and the CTA reads “Purchase Gift Card,” carrying the amount into the purchase wizard. Card logos are larger on the 3D, print, and email cards.
- **Mobile Home Nav**: Remove the Contact item that wrapped below Home and restore the five-item bottom navigation.
- **Native SMS Consent Default**: The native booking flow now defaults SMS updates to off instead of pre-checking consent.
- **Admin Recovery Exclusion**: Exclude admin and team accounts from automatic recovery and win-back audiences, while preserving the owner allowlist for the test recovery email.
- **Recovery Sweep Customer Exclusions**: Skip expired Maintenance Refresh drafts whose email or name matches an existing customer with appointments, invoices, or subscriptions. The owner's test email is allowlisted so the real email can still be reviewed.
- **Unsubscribe Page Access**: Allow `/unsubscribe` through the Clerk middleware so campaign recipients can manage email preferences without signing in.
- **Abandoned Recovery Pipeline**: Send the first recovery email at 20 minutes and a follow-up at 24 hours, keep recovery jobs alive after a draft expires, use the public web origin for resume links, and track recovery sends, clicks, and conversions.
- **Membership Checkout Label**: Show the membership plan name and first-month/recurring details on the Stripe Checkout line item instead of the generic "Full Service Payment" label.
- **Booking Vehicle Reset**: Allow removing every vehicle entry, including the first, and add a Reset action that clears all entries and saved-vehicle selections; onboarding also allows clearing the first vehicle.
- **Semi Pricing Exclusivity**: Require an exact Semi price row for typed vehicles so Semi no longer inherits every Truck-priced service; legacy-size fallback remains only for vehicles without a vehicle type.
- **Subscription Email Branding**: Use the public web origin for the River City MD logo so subscription emails render the brand image reliably.
- **Vercel Monorepo Build**: Resolve the backend path from either the repository root or the web project root so both Vercel projects can run the Convex deployment build.
- **Vercel Project Compatibility**: Run the Convex deployment only in projects with `CONVEX_DEPLOY_KEY`; build the separate web project against its configured Convex URL.
- **Vercel Build Configuration**: Move the conditional deployment logic into the web package script to stay within Vercel's `buildCommand` length limit.
- **Subscription Billing Date**: Save the customer's card without a trial, then charge and schedule service on the selected start date.
- **SEO Route Access**: Serve `/robots.txt` and `/sitemap.xml` to unauthenticated visitors so search engines can fetch crawl metadata instead of hitting the Clerk sign-in redirect.
- **Subscription First-Invoice Webhook Race**: Ignore the first subscription invoice (`subscription_create`) in the renewal handler, dedupe completed checkout deliveries, and skip already-booked cycles so the first appointment cannot be double-booked.
- **Subscription Card Layout**: Compact the dashboard subscription cards into a side-by-side grid with side-by-side date and time pickers and a slim address bar, for both pending-payment and active subscriptions.
- **Dashboard Multi-Vehicle Booking**: Match the /book experience in the dashboard new-appointment form — multi-vehicle selection, per-vehicle accordion service selection (package → add-ons → recurring plans with selection summaries and auto-advance), per-vehicle pet fees, per-vehicle review breakdown, and per-vehicle service mappings on the booking draft.
- **Saved Vehicles in Booking Flow**: Signed-in users now see their saved vehicles as one-click chips in the /book flow's vehicle step (fully pre-filled entries, removable), the first vehicle entry auto-fills from their saved data, and the phone number prefills in the personal-info step — no more retyping known information.

### Changed
- **Homepage Pricing CTA**: Move the Book Appointment button and deposit note directly below the pricing cards, before Add-ons and Gift Cards.
- **Gift Card Headline**: Updated the gift card page headline to “Give them that new-car feeling”.
- **Dashboard Subscription Card Layout**: Stack the service time picker under the service date and show subscription cards in three columns on wide screens so they no longer stretch across the dashboard.
- **Agent Docs**: Point `AGENTS.md` and `CLAUDE.md` at the monorepo Convex AI guidelines path (`packages/backend/convex/_generated/ai/guidelines.md`).
- **Convex AI-Files State**: Record the current section hashes in `packages/backend/convex/_generated/ai/ai-files.state.json` so Convex CLI runs no longer "repair" the agent docs back to the pre-monorepo path.

## [v1.2.8] - 2026-09-14
### Changed
- **Radar Driving Distance for Travel Fees**: Calculate travel fees using actual road driving distance from Radar's Route Distance API (`/v1/route/distance`) instead of straight-line (Haversine) distance, with graceful fallback to Haversine on network or service disruptions.

## [v1.2.7] - 2026-09-14
### Changed
- **Homepage Services Section**: Updated the "Professional services for every need" section to reflect the latest 6-service offerings layout: Maintenance, Signature, Deep Reset, Interior Reset, Decon + Protect, and 18 mo Ceramic, with updated checkmark features and top-aligned check icons.

## [v1.2.6] - 2026-09-02
### Fixed
- **Convex Production Deployment**: Run the backend package's Convex production deployment from the monorepo Vercel build before publishing the web app.
- **Service Presentation Repair**: Seed missing service categories and correct legacy ceramic packages to optional upgrade booking roles with a dry-run-first admin mutation.

## [v1.2.5] - 2026-09-02
### Fixed
- **Landing Pricing Category Fallbacks**: Keep valid uncategorized Full Detail products on the homepage and classify decontamination/protection packages under Exterior when explicit category records are unavailable.

## [v1.2.4] - 2026-08-31
### Added
- **Profile Portal Navigation**: Moved invoices and subscriptions under the Profile route with shared back navigation and Profile, Invoices, and Plans tabs.
- **Admin View Switching**: Added an admin-only switch between the mobile Admin Portal and Customer Portal views for the `cg@rocktownlabs.com` test account when its Convex role is `admin`.

### Fixed
- **Native Portal Routing**: Added nested Profile routes and removed dead root-level portal pages so customer portal destinations resolve as real navigable screens.

## [v1.2.3] - 2026-08-31
### Fixed
- **Expo Web Browser Compatibility**: Lazily load `expo-web-browser` and fall back to React Native `Linking` so existing development clients without the newly added native module no longer crash at route discovery.

## [v1.2.2] - 2026-08-31
### Added
- **Native Stripe Checkout Return & Customer Portal**: Return authenticated mobile customers to a booking confirmation route, reconcile paid Checkout Sessions to their existing account, display appointment IDs/status badges, and expose appointment, invoice, balance-payment, and subscription management links.

### Fixed
- **Native Booking Visibility**: Refresh and classify pending/rescheduled appointments consistently with the web portal, while guarding checkout confirmation and preventing unpaid delayed-payment sessions from being fulfilled.
- **Stripe Test Mock URL Validation**: Restrict Stripe test interception to the exact `api.stripe.com` hostname.

## [v1.2.1] - 2026-08-30
### Added
- **Native In-App Accordion Booking Flow (`apps/native/app/book.tsx`)**: Replaced external browser reliance with a complete native 4-step wizard:
  - Step 1: Radar-backed address search with Arkansas service territory verification and live travel fee calculation.
  - Step 2: Live availability schedule and duration-aware time slot picker (`TimeSlotPicker`).
  - Step 3: Saved garage vehicle selector + NHTSA vehicle lookup with vehicle condition toggles (Pet Hair Extraction +$40, Heavy Soil / Mud).
  - Step 4: Per-vehicle collapsible accordion for detailing packages (Full Detail, Interior, Exterior) with live vehicle-type pricing, wax & ceramic upgrades, and add-on enhancements.
  - Review & Checkout: Summary breakdown with 3 payment methods (Pay Deposit Now via Stripe with post-service invoice, Pay Full Price Upfront via Stripe, or Pay Remaining Balance in Person).
- **Vehicle & Appointment Detail ID Pages**: Added `apps/native/app/vehicles/[id].tsx` and `apps/native/app/appointments/[id].tsx` with vehicle service histories, Stripe hosted invoice access, in-app reschedule modal, and cancellation.

### Fixed
- **Navigation Context Render Error**: Unified route structure in `apps/native/app/_layout.tsx` into a single root `<Stack>` tree observed by `AuthGuard`, eliminating conditional stack rendering errors on booking modals.
- **Brand Consistency**: Styled all company name references as `RiverCityMD`.

## [v1.2.0] - 2026-08-30
### Added
- **Mobile Customer Onboarding**: Added a 2-step native onboarding flow (`app/(onboarding)/index.tsx`) collecting user contact info, phone number with formatting, service address with Arkansas service area validation, and multi-vehicle garage entries with NHTSA/VPIC vehicle search and auto-classification.
- **Mobile Multi-Step Booking Wizard**: Added a 4-step streamlined booking wizard (`app/book.tsx`) that pre-loads onboarding data (saved address and garage vehicles), supports adding ad-hoc vehicles, calculates real-time travel fees, verifies duration-aware time slot availability, supports per-vehicle service package selection (required base package, add-ons, subscriptions), calculates pet fees, and creates Stripe online checkout or in-person bookings.
- **Mobile Admin Experience**: Added complete mobile admin portal navigation and screens mirroring the web admin portal:
  - Overview dashboard (`(admin)/index.tsx`) with monthly KPIs (revenue, appointments, active customers, deposits), upcoming schedule, and pending trip log alerts.
  - Appointments management (`(admin)/appointments.tsx`) with status filters (Pending, Confirmed, In Progress, Completed, Cancelled), customer search, contact shortcuts (Call, SMS), and quick status update actions.
  - Customers directory (`(admin)/customers.tsx`) with customer search, contact shortcuts, garage vehicles, lifetime visits, and total spent.
  - Services management (`(admin)/services.tsx`) with category tabs, size-based pricing breakdown (Small, Medium, Large), and online availability toggles.
  - Financials & Invoices (`(admin)/payments.tsx`) with invoice search and payment statuses.
  - Out-of-Area request review (`(admin)/out-of-area.tsx`) with customer details and status approval actions.
  - Customer reviews (`(admin)/reviews.tsx`) with star rating visualization and testimonials.
  - Fleet trip logs (`(admin)/logs.tsx`) with mileage and fuel expense tracking.
  - Business settings (`(admin)/settings.tsx`) showing deposit rates, pet fee tiers, travel fee origin hub, and business info.
- **Shared Mobile UI Components**: Added native Input, Badge, Switch, Modal, VehicleLookup, AddressSearch, and TimeSlotPicker primitives built on Tailwind / NativeWind.
- **Role-Based Auth & Onboarding Routing**: Configured root navigation (`app/_layout.tsx`) to route admins to the Admin portal, incomplete customer profiles to Onboarding, and complete customer profiles to the Customer Portal.

### Changed
- **Customer Portal Features**: Enhanced Customer Overview with instant "Book Detail Now" CTA, added vehicle addition modal with VPIC search to Garage (`(tabs)/vehicles.tsx`), added upcoming/past tabs with live rescheduling to Appointments (`(tabs)/appointments.tsx`), and added SMS notification preference toggles to Profile (`(tabs)/profile.tsx`).

## [v1.1.2] - 2026-08-28
### Added
- **Mobile App Foundation**: Added a pnpm/Turborepo workspace with an Expo native-bare app, shared Convex backend package, shared environment package, and React Native Reusables configuration.
- **Customer Mobile Shell**: Added native Overview, Appointments, Vehicles, Reviews, and Profile tabs backed by the existing Convex API.
- **Native Clerk Authentication**: Added Clerk Expo provider/token caching and Clerk's native `AuthView` sign-in/sign-up flows.

### Fixed
- **Customer Mobile Navigation**: Corrected the web dashboard's primary mobile tab to link to `/dashboard/appointments` and use the same label as the native app.
- **CI Workspace Setup**: Updated the test workflow to use pnpm 11, Node.js 22.13+, and the new Turborepo quality-gate scripts.
- **Vercel Monorepo Build**: Configured Vercel to detect the Next.js web package and run its workspace build from the repository root, including the root framework marker required by the existing project configuration.

### Changed
- **Web App Package**: Moved the existing Next.js application into `apps/web` while preserving its routes, components, tests, and Convex integrations.
- **Backend Package**: Moved Convex functions and generated types into `packages/backend` for web and native reuse.

## [v1.1.1] - 2026-08-14
### Fixed
- **Multi-Vehicle Appointment Edit Duration & Availability**: Fixed `appointments.update`, `create`, `previewWorkAdjustment`, and `applyWorkAdjustment` in `convex/appointments.ts` to pass per-vehicle service mappings (`vehicleServices`) to `buildVehicleServiceItems` and `buildAdjustmentPricing`. This prevents service duplication across vehicles (e.g. 290 minutes doubling to 580 minutes) that triggered false "Outside business hours" / `TIME_SLOT_UNAVAILABLE` errors when updating services on multi-vehicle appointments.
- **Single and Multi-Vehicle Service Retention**: Refined `buildUpdatedVehicleServices` to correctly assign all services for single-vehicle updates while preserving individualized service allocations for multi-vehicle appointments.

### Added
- **Modernized Service Selection Dialog & UX**: Revamped appointment service editing in `components/admin/appointment-detail-client.tsx`. Replaced lengthy 25+ service lists with a focused per-vehicle "Manage Services" dialog featuring instant search filtering, category tabs (All, Standard Packages, Add-ons), individual checkboxes, and live price/duration summaries.
- **Transparent Duration & Timing Breakdown**: Added a schedule and duration breakdown card to the appointment edit and view views showing services duration (e.g. 290 min), pet fee time, travel buffer (e.g. 15 min for 6.2 miles), and total blocked booking window (e.g. 305 min), making time calculations explicit and transparent to administrators.
- **Per-Vehicle Service Chips**: Each selected vehicle card now displays its chosen services with compact category badges, duration indicators, vehicle-specific prices, and quick 1-click removal buttons.

---

## [v1.1.0] - 2026-08-10
### Added
- **Per-Vehicle Service Accordion in Admin Edit**: Added a mobile-friendly per-vehicle service accordion selector to `components/admin/appointment-detail-client.tsx`. Admins editing single or multi-vehicle appointments can now expand an accordion under each vehicle to toggle and individualize services scoped specifically to that vehicle's size and type.

---

## [v1.0.9] - 2026-08-10
### Fixed
- **Invoice Discount Preservation on Edit**: Updated `appointments.update` and `appointments.applyWorkAdjustment` in `convex/appointments.ts` to compute invoice totals via `getInvoiceTotalAfterDiscount`. This ensures existing coupon discounts (e.g. 20% biweekly client discounts) are preserved and subtracted when admins edit appointment details, add pet hair fees, or update travel distance.

---

## [v1.0.8] - 2026-08-10
### Fixed
- **Client Error Toast Handling**: Added `getErrorMessage` helper to extract structured error payloads (`error.data.message` or `error.data`) from Convex `ConvexError` instances, preventing generic `"Server Error Called by client"` internal wrapper messages from displaying on client error toasts.
- **Per-Vehicle Service Pricing on Edit**: Updated `buildVehicleServiceItems` in `convex/appointments.ts` to respect `vehicleServices` mapping, isolating per-vehicle pricing and preventing cross-vehicle availability errors during appointment updates.

---

## [v1.0.7] - 2026-08-10
### Fixed
- **Multi-Vehicle Scheduling Duration**: Fixed `getSchedulingDurationInternal` draft duration calculation so service durations are evaluated per vehicle instead of applying all draft service durations to every vehicle. This resolves false "Outside business hours" errors when checking out multi-vehicle bookings.
- **Checkout Slot Availability Error Handling**: Updated `createCheckoutSessionForDraft` to throw structured `ConvexError` instead of generic `Error` on slot availability failure, enabling clean customer error messages on booking checkout.

---

## [v1.0.6] - 2026-07-18
### Changed
- **Invoice Due Dates**: Shortened default remaining-balance invoice due dates from 30 days to 3 days for booked, admin-created, supplemental, and legacy Stripe invoice creation flows.
- **Service Copy**: Renamed the landing page "Quick Clean" service label to "Express Detail".

---

## [v1.0.5] - 2026-07-18
### Added
- **Booking Checkout Promo Codes**: Added a promo code input to the booking checkout order summary with live red/green validation feedback. Codes resolve against Stripe promotion codes first, then coupon IDs, enforcing usage rules (active status, expiration, redemption caps, minimum order value). Full-payment checkouts apply the coupon via Stripe `discounts`; deposit bookings apply the discount to the remaining balance invoice.
- **Discounts on Active Appointments**: Admins can now apply, replace, or remove coupons on pending, confirmed, and in-progress appointments whenever the invoice still has a collectible balance — including invoices marked paid with a remaining balance (e.g. after manual mark-paid). Applying re-opens the invoice and reissues the Stripe invoice for the reduced balance.

### Fixed
- **Appointment Service Prices by Vehicle Type**: Appointment detail pricing now reflects per-vehicle-type service pricing.
- **Mobile Appointment Actions**: The appointment detail page CTAs now stack below the back button on mobile instead of crowding the same row.

---

## [v1.0.4] - 2026-06-18
### Added
- **Editable Customer Vehicles (Admin)**: Expanded the admin Customer Detail page to allow inline editing of customer vehicles (Year, Make, Model, Color, License Plate, Notes). This triggers auto-classification on save to update sizes and types without needing deletion.
- **Service Descriptions at Checkout (Dashboard)**: Made services in the customer dashboard appointment booking summary clickable, revealing a Dialog containing complete service descriptions, matching the public booking flow behavior.

### Fixed
- **Active Appointment Service Edits**: Allowed admins to add services to already-started pending appointments without rebooking the active time slot.
- **In-Progress Work Adjustments**: Allowed admins to add or remove services on in-progress appointments without failing availability checks for the already-started time slot.
- **Service Deletion Guidance**: Added a clear hide path for services with appointment history so admins can remove them from new bookings without breaking existing appointment records.
- **HEIC Image Upload Fallbacks**: Fixed HEIC/HEIF photo uploads being rejected with a "client error" when browser MIME types fallback to `application/octet-stream`. Falls back to parsing filename extensions and maps them to `image/heic`/`image/heif` or relaxes backend verification to match.
- **Editable Vehicle Mutation**: Expanded `updateVehicle` mutation in `convex/vehicles.ts` to accept optional `year`, `make`, `model`, and `classification` arguments to support fully updating vehicle profiles rather than forcing delete/recreate.

---

## [v1.0.3] - 2026-06-16
### Added
- **Multi-Vehicle Customer Management**: Added a dialog/form to the admin Customer Detail page to register new vehicles directly to a customer's profile.
- **Inline Vehicle Creation in Edit Appointment**: Added a sub-form to add new vehicles directly when editing an appointment, automatically selecting the newly created vehicle for the appointment and updating the pricing breakdown.

---

## [v1.0.2] - 2026-06-15
### Fixed
- **Relay Upload CORS**: Configured the `/api/r2-upload-relay` route as a public route in Clerk middleware (`proxy.ts`). This resolves the CORS issue when unauthenticated guest users try to upload booking photos.

---

## [v1.0.1] - 2026-06-15
### Added
- **R2 Upload Relay Route**: Added `/api/r2-upload-relay` to relay photo uploads to R2 to avoid client CORS/connection errors.
- **UTV/Side-by-side Classification**: Implemented classification rule for UTV/side-by-side vehicle models (e.g., Can-Am Defender, Maverick) and added unit tests.

### Fixed
- **Upload Failover**: Configured `VehicleLookupCard` to fall back to the relay upload route if direct signed URL upload fails.
- **Booking Flow State Cleanup**: Fully reset forms (including active services, expanded index settings) and cleared local storage keys (`booking-storage`, `selectedAddress`, `appointmentFormData`) when resetting/cancelling the booking flow.

---

## [v1.0.0] - 2026-06-13
### Added
- **Coupon Dashboard**: Built a coupons administration panel (`/admin/coupons`) with stats summaries (total coupons, active coupons, and total redemptions) and a dialog to create/delete coupons on Stripe.
- **On-the-Fly Coupon Creation**: Added a "Quick Discount" selector in Invoice/Appointment details, supporting automatic creation of Stripe coupons on application if they don't exist.
- **Navigation Integration**: Linked the Coupons dashboard in both desktop and mobile sidebars (using Lucide's ticket icon).
- **Contiguous Travel Sliders**: Integrated interactive double-thumb range sliders directly inside Tier 1 and Tier 2 travel fee cards.
- **Smart Range Validation**: Added real-time contiguous validation checks inside travel rules to prevent saving if gaps or overlaps exist between tiers.
- **Appointments Pricing Sync**: Updated appointments list view to show invoice-specific discounted totals and render cancelled appointments as `$0.00` in red alongside crossed-out original prices.
- **Test Coverage**: Added comprehensive integration test suites for coupon voiding, reissuing, and db updates.

---

## [v0.8.0] - 2026-05-15 to 2026-06-12
### Added
- **In-Progress Adjustments**: Supported adjusting services, vehicles, and prices on appointments already marked "in-progress" before invoicing.
- **Booking Photo Previews**: Surfaced vehicle "before" photos and counts directly inside the admin appointment list rows.
- **Trip Log Automation**: Added automated backfills of required trip logs for completed appointments.
- **Isolated Service Editing**: Moved service editing panels to dedicated sub-routes instead of inline modals.

---

## [v0.7.0] - 2026-04-10 to 2026-05-14
### Added
- **Configurable Travel Origin**: Allowed admins to change coordinates and starting addresses for travel calculations.
- **Configurable Travel Rates**: Enabled per-mile rate configuration fields for travel pricing.
- **Travel Buffers**: Added travel buffer times dynamically for long-distance bookings.
- **Out-of-Area Workflow**: Built review workflows and deposit detail reviews for booking drafts outside the service radius.

---

## [v0.6.0] - 2026-03-01 to 2026-04-09
### Added
- **Booking Flow Relocation**: Moved scheduling flow to a clean, public `/book` route.
- **Clerk Public Routes**: Configured middleware to allow unauthenticated access to the booking funnel.
- **Accordion Selection**: Redesigned the vehicles and services selection step into collapsible accordions.
- **Vehicle Suggestion Cleanup**: Removed redundant EPA/NHTSA classification tags from vehicle search suggestions.

---

## [v0.5.0] - 2026-01-24 to 2026-02-28
### Added
- **Vehicle-Size Pricing**: Implemented SUV/Truck/Car pricing tiers for detailing packages and add-ons.
- **Vehicle Filtering**: Filtered available booking products based on selected vehicle types.
- **UI Polish**: Clamped service description lengths in admin lists and resolved duration sync issues.

---

## [v0.4.0] - 2026-01-01 to 2026-01-23
### Added
- **Clerk Auth Migration**: Migrated from custom `@convex-dev/auth` schema to Clerk authentication.
- **Clerk Onboarding**: Set up onboarding redirect layouts and mapped user role permissions to Clerk `publicMetadata`.
- **Role Assignment**: Created organization-based role checking middleware to redirect authenticated users.
- **Webhook Sync**: Added Clerk webhook handlers to create, update, and delete corresponding Convex user records.

---

## [v0.3.0] - 2025-12-08 to 2025-12-31
### Added
- **Radar address autocomplete**: Integrated Radar SDK address selection inside booking modals.
- **Post-Deposit Stripe Invoices**: Automated Stripe invoice creation after deposit payment completes.
- **Integration Test Setup**: Added compatibility mocks for Response objects and fetch endpoints in vitest suites.
- **Unified Address Fields**: Standardized address forms across customer dashboard.

---

## [v0.2.0] - 2025-11-07 to 2025-12-07
### Added
- **Resend Email Integration**: Configured Resend email infrastructure for customer confirmations.
- **Email Testing**: Created localhost mock email delivery tools.
- **Time Slot Blocking**: Implemented 2-hour slot blocking rules for 90-minute services.
- **Business Hours Setup**: Created admin configuration pages for business availability settings.

---

## [v0.1.0] - 2025-10-09 to 2025-11-06
### Added
- **Platform Base**: Initial repository setup and Convex table structures.
- **Booking Funnel**: Developed multi-step booking forms (replacing external cal.com embedding).
- **Stripe Mappings**: Mapped user sign-ups to Stripe customer registration profiles.
- **Admin CRUD**: Built initial user and service management views.
