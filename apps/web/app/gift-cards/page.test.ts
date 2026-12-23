import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vitest";

vi.mock("@/components/home/navbar", () => ({
  default: () => null,
}));

vi.mock("@/components/gift-cards/gift-card-purchase-client", () => ({
  GiftCardPurchaseClient: () => null,
}));

import { metadata } from "./page";

const testDir = dirname(fileURLToPath(import.meta.url));
const ogImagePath = resolve(testDir, "../../public/og-gift-cards.png");
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

test("gift cards page exports route-specific Open Graph, Twitter, and canonical metadata", () => {
  expect(metadata.alternates?.canonical).toBe("/gift-cards");
  expect(metadata.openGraph).toMatchObject({
    url: "/gift-cards",
    title: metadata.title,
    description: metadata.description,
    images: [
      {
        url: "/og-gift-cards.png",
        width: 1200,
        height: 630,
        type: "image/png",
      },
    ],
  });
  expect(metadata.twitter).toMatchObject({
    card: "summary_large_image",
    title: metadata.title,
    description: metadata.description,
    images: [
      {
        url: "/og-gift-cards.png",
        width: 1200,
        height: 630,
      },
    ],
  });
});

test("gift cards Open Graph image exists with exact 1200x630 PNG dimensions", () => {
  const png = readFileSync(ogImagePath);
  expect(png.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
});
