CREATE TABLE "usage" (
	"person" text NOT NULL,
	"day" text NOT NULL,
	"tokens" integer NOT NULL,
	CONSTRAINT "usage_person_day_pk" PRIMARY KEY("person","day")
);
--> statement-breakpoint
CREATE TABLE "readings" (
	"key" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"reading" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "tokens" integer DEFAULT 0 NOT NULL;
