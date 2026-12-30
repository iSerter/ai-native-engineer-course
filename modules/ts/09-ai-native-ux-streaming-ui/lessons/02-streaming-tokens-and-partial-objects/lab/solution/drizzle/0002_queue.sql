ALTER TABLE "reports" ADD COLUMN "day" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "recipient" text;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "status" text DEFAULT 'queued' NOT NULL;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "lease" text;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "lease_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "asks" jsonb;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "asked_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "answer" text;
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "sending_since" timestamp with time zone;
--> statement-breakpoint
UPDATE "reports" SET "status" = 'finished' WHERE "result" IS NOT NULL;
