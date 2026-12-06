CREATE TABLE "company_role_permissions" (
	"company_id" uuid NOT NULL,
	"role" text NOT NULL,
	"permission" text NOT NULL,
	"allowed" boolean NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "company_role_permissions_company_id_role_permission_pk" PRIMARY KEY("company_id","role","permission")
);
--> statement-breakpoint
ALTER TABLE "user_invitations" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "user_invitations" ADD COLUMN "last_name" text;--> statement-breakpoint
ALTER TABLE "user_invitations" ADD COLUMN "job_title" text;--> statement-breakpoint
ALTER TABLE "user_invitations" ADD COLUMN "department" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "department" text;--> statement-breakpoint
ALTER TABLE "company_role_permissions" ADD CONSTRAINT "company_role_permissions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_role_permissions" ADD CONSTRAINT "company_role_permissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO "roles" ("name", "scope", "description") VALUES
	('company_admin', 'company', 'KULSAN company admin: people, roles, integrations, agents, brain and approvals'),
	('executive', 'company', 'KULSAN executive: strategy assistant, reports, rule approval'),
	('manager', 'company', 'KULSAN manager: department lead, proposes and approves rules'),
	('employee', 'company', 'KULSAN employee: My Kulsan, knowledge sharing, rule proposals'),
	('intern', 'company', 'KULSAN intern or guest: limited access, own contributions')
ON CONFLICT ("name") DO NOTHING;
