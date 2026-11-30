CREATE INDEX "order_items_order_id_idx" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_user_created_idx" ON "orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "products_active_category_idx" ON "products" USING btree ("is_active","category");--> statement-breakpoint
CREATE INDEX "tryon_sessions_user_started_idx" ON "tryon_sessions" USING btree ("user_id","started_at");