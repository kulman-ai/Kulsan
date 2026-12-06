CREATE TABLE "kulsan_conversation_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"cards" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kulsan_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"project_id" uuid,
	"title" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kulsan_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kulsan_conversation_messages" ADD CONSTRAINT "kulsan_conversation_messages_conversation_id_kulsan_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."kulsan_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kulsan_conversations" ADD CONSTRAINT "kulsan_conversations_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kulsan_conversations" ADD CONSTRAINT "kulsan_conversations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kulsan_conversations" ADD CONSTRAINT "kulsan_conversations_project_id_kulsan_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."kulsan_projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kulsan_projects" ADD CONSTRAINT "kulsan_projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kulsan_projects" ADD CONSTRAINT "kulsan_projects_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kulsan_conversation_messages_conversation_idx" ON "kulsan_conversation_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "kulsan_conversations_user_updated_idx" ON "kulsan_conversations" USING btree ("company_id","user_id","updated_at");--> statement-breakpoint
CREATE INDEX "kulsan_projects_owner_idx" ON "kulsan_projects" USING btree ("company_id","owner_id");