CREATE TABLE "reports" (
	"id" text PRIMARY KEY NOT NULL,
	"person" text NOT NULL,
	"request" text NOT NULL,
	"created" bigint NOT NULL,
	"version" text,
	"starts" integer DEFAULT 0 NOT NULL,
	"result" jsonb
);
--> statement-breakpoint
CREATE INDEX "reports_person" ON "reports" USING btree ("person");
