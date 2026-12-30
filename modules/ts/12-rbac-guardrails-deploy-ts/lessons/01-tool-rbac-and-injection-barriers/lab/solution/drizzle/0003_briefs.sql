CREATE TABLE "briefs" (
	"id" text PRIMARY KEY NOT NULL,
	"person" text NOT NULL,
	"question" text NOT NULL,
	"result" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brief_versions" (
	"brief" text NOT NULL REFERENCES "briefs"("id"),
	"version" integer NOT NULL,
	"points" jsonb NOT NULL,
	"before" integer,
	PRIMARY KEY ("brief", "version")
);
