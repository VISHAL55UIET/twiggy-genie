CREATE TABLE "group_carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"host_user_id" uuid NOT NULL,
	"restaurant_id" uuid NOT NULL,
	"invite_token" text NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_carts_invite_token_unique" UNIQUE("invite_token")
);
--> statement-breakpoint
ALTER TABLE "cart_items" ADD COLUMN "group_cart_id" uuid;--> statement-breakpoint
ALTER TABLE "cart_items" ADD COLUMN "added_by_name" text;--> statement-breakpoint
ALTER TABLE "group_carts" ADD CONSTRAINT "group_carts_host_user_id_users_id_fk" FOREIGN KEY ("host_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_carts" ADD CONSTRAINT "group_carts_restaurant_id_restaurants_id_fk" FOREIGN KEY ("restaurant_id") REFERENCES "public"."restaurants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_group_cart_id_group_carts_id_fk" FOREIGN KEY ("group_cart_id") REFERENCES "public"."group_carts"("id") ON DELETE cascade ON UPDATE no action;