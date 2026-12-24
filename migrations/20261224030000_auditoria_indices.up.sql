-- AUD F4/F5: indices para listados y busquedas frecuentes.
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_email_lower ON orders(lower(customer_email));
CREATE INDEX IF NOT EXISTS idx_articles_system_alias ON articles(system_alias);
CREATE INDEX IF NOT EXISTS idx_analytics_type_created ON analytics_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(lower(email));
