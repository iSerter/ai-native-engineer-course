CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_textsearch;
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" text PRIMARY KEY NOT NULL,
	"team" text NOT NULL,
	"title" text NOT NULL,
	"text" text NOT NULL,
	"words" text NOT NULL,
	"embedding" vector(384) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drafts" (
	"row" serial NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"person" text NOT NULL,
	"title" text NOT NULL,
	"document" text NOT NULL,
	"quote" text NOT NULL,
	"asked" bigint,
	"created" text
);
--> statement-breakpoint
CREATE TABLE "connections" (
	"person" text PRIMARY KEY NOT NULL,
	"state" text,
	"verifier" text,
	"discovery" text,
	"tokens" text
);
--> statement-breakpoint
CREATE INDEX "drafts_person" ON "drafts" USING btree ("person");
--> statement-breakpoint
CREATE INDEX "documents_words" ON "documents" USING bm25 ("words") WITH (text_config = 'simple');
