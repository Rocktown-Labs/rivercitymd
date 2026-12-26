import type { Metadata } from "next";

import Navbar from "@/components/home/navbar";
import { GiftCardPurchaseClient } from "@/components/gift-cards/gift-card-purchase-client";

const giftCardsTitle = "Gift Cards — River City Mobile Detailing";
const giftCardsDescription =
  "Give them that new-car feeling. Buy a River City Mobile Detailing gift card, send it by email, or print it at home. Never expires.";
const giftCardsOgImage = "/og-gift-cards.png";
const giftCardsOgImageAlt =
  "River City Mobile Detailing gift card front and back preview";

export const metadata: Metadata = {
  title: giftCardsTitle,
  description: giftCardsDescription,
  alternates: {
    canonical: "/gift-cards",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/gift-cards",
    siteName: "River City Mobile Detailing",
    title: giftCardsTitle,
    description: giftCardsDescription,
    images: [
      {
        url: giftCardsOgImage,
        width: 1200,
        height: 630,
        alt: giftCardsOgImageAlt,
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: giftCardsTitle,
    description: giftCardsDescription,
    images: [
      {
        url: giftCardsOgImage,
        width: 1200,
        height: 630,
        alt: giftCardsOgImageAlt,
      },
    ],
  },
};

export default async function GiftCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; canceled?: string }>;
}) {
  const { amount, canceled } = await searchParams;
  const initialAmount = Number(amount);
  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(201,162,39,0.08),_transparent_45%)] pb-20">
        <div className="mx-auto max-w-6xl px-4 pt-28 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8a6a12]">
              River City Gift Cards
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-tight sm:text-5xl">
              Give them that new-car feeling
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Choose an amount, add a note, and send it by email or print it at
              home. They can use it on any service or outstanding invoice. It
              never expires.
            </p>
          </div>
          <GiftCardPurchaseClient
            canceled={canceled === "1"}
            initialAmount={
              Number.isFinite(initialAmount) &&
              initialAmount >= 100 &&
              initialAmount <= 1000 &&
              initialAmount % 100 === 0
                ? initialAmount
                : undefined
            }
          />
        </div>
      </main>
    </>
  );
}
