CREATE TYPE "public"."harness_rule_status" AS ENUM('pending', 'active', 'archived', 'rejected');--> statement-breakpoint
CREATE TABLE "harness_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"value" numeric(7, 2) NOT NULL,
	"unit" text DEFAULT '%' NOT NULL,
	"version" integer,
	"status" "harness_rule_status" DEFAULT 'pending' NOT NULL,
	"justification" text NOT NULL,
	"source_ref" text,
	"proposed_by" uuid NOT NULL,
	"approved_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"approved_at" timestamp,
	"archived_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"reference" text NOT NULL,
	"customer_name" text NOT NULL,
	"amount_excl_tax" numeric(14, 2) NOT NULL,
	"direct_cost" numeric(14, 2) NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "harness_rules" ADD CONSTRAINT "harness_rules_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harness_rules" ADD CONSTRAINT "harness_rules_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harness_rules" ADD CONSTRAINT "harness_rules_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "harness_rules_one_active_idx" ON "harness_rules" USING btree ("company_id","key") WHERE "harness_rules"."status" = 'active';--> statement-breakpoint
CREATE INDEX "harness_rules_company_key_status_idx" ON "harness_rules" USING btree ("company_id","key","status");--> statement-breakpoint
CREATE INDEX "quotes_company_created_idx" ON "quotes" USING btree ("company_id","created_at");