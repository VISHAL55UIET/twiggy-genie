CREATE TABLE "group_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_cart_id" uuid NOT NULL,
	"dish_id" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"added_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_items_group_dish_person_uq" UNIQUE("group_cart_id","dish_id","added_by_name")
);
--> statement-breakpoint
ALTER TABLE "group_items" ADD CONSTRAINT "group_items_group_cart_id_group_carts_id_fk" FOREIGN KEY ("group_cart_id") REFERENCES "public"."group_carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_items" ADD CONSTRAINT "group_items_dish_id_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."dishes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_items_group_idx" ON "group_items" USING btree ("group_cart_id");