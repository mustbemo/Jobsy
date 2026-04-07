CREATE TABLE "extension_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "extension_accounts_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "extension_auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "extension_auth_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "extension_synced_data" (
	"account_id" text PRIMARY KEY NOT NULL,
	"encrypted_payload" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "extension_auth_sessions" ADD CONSTRAINT "extension_auth_sessions_account_id_extension_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."extension_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extension_synced_data" ADD CONSTRAINT "extension_synced_data_account_id_extension_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."extension_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "extension_auth_sessions_accountId_idx" ON "extension_auth_sessions" USING btree ("account_id");