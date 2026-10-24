-- Client feedback (PLAYBOOK Phase 12): full address, sockets per vehicle type, photo kinds,
-- ₹3–₹10 pricing, per-socket double-booking guard, verified-customer reviews.

-- CreateEnum
CREATE TYPE "photo_kind" AS ENUM ('BUILDING', 'CHARGER');

-- The optional "last 4 digits of the bank account" field is gone.
ALTER TABLE "users" DROP COLUMN "account_last4";

-- AlterTable
ALTER TABLE "listings" ADD COLUMN "building_name" TEXT NOT NULL DEFAULT '',
ADD COLUMN "state" TEXT NOT NULL DEFAULT '',
ADD COLUMN "car_sockets" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "scooter_points" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "listing_photos" ADD COLUMN "kind" "photo_kind" NOT NULL DEFAULT 'CHARGER';

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN "vehicle_type" TEXT NOT NULL DEFAULT 'CAR',
ADD COLUMN "socket_no" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "reviews" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "listing_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "reviews_booking_id_key" ON "reviews"("booking_id");

-- CreateIndex
CREATE INDEX "reviews_listing_id_idx" ON "reviews"("listing_id");

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "listings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Hand-written SQL. Never let a later migration drop these. ─────────────

-- Price per hour: ₹3 to ₹10. Existing listings are clamped into the range first.
UPDATE listings SET price_per_hour_paise = LEAST(GREATEST(price_per_hour_paise, 300), 1000);
ALTER TABLE listings DROP CONSTRAINT price_ck;
ALTER TABLE listings ADD CONSTRAINT price_ck CHECK (price_per_hour_paise BETWEEN 300 AND 1000);

-- At least one socket or point; car connectors are only required when there are car sockets.
ALTER TABLE listings ADD CONSTRAINT sockets_ck
  CHECK (car_sockets BETWEEN 0 AND 20 AND scooter_points BETWEEN 0 AND 20 AND car_sockets + scooter_points >= 1);
ALTER TABLE listings DROP CONSTRAINT connectors_ck;
ALTER TABLE listings ADD CONSTRAINT connectors_ck CHECK (car_sockets = 0 OR cardinality(connector_types) >= 1);

ALTER TABLE bookings ADD CONSTRAINT vehicle_type_ck CHECK (vehicle_type IN ('CAR', 'SCOOTER'));
ALTER TABLE bookings ADD CONSTRAINT socket_no_ck CHECK (socket_no >= 1);

-- No double booking, now per socket: two drivers can't hold the same socket at overlapping times.
ALTER TABLE bookings DROP CONSTRAINT no_overlapping_active_bookings;
ALTER TABLE bookings ADD CONSTRAINT no_overlapping_active_bookings
  EXCLUDE USING gist (listing_id WITH =, vehicle_type WITH =, socket_no WITH =, tstzrange(start_at, end_at, '[)') WITH &&)
  WHERE (status IN ('PENDING_PAYMENT', 'PENDING_VERIFICATION', 'CONFIRMED'));

ALTER TABLE reviews ADD CONSTRAINT rating_ck CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
