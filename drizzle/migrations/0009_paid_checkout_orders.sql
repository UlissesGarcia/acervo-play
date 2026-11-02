CREATE TABLE public.checkout_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash text NOT NULL UNIQUE,
 environment text NOT NULL CHECK (environment IN ('sandbox','live')),
 transaction_id text UNIQUE,
 subscription_id text UNIQUE,
 customer_email text,
 user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 status text NOT NULL DEFAULT 'pending',
 paid_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.checkout_orders TO authenticated;
GRANT ALL ON public.checkout_orders TO service_role;
ALTER TABLE public.checkout_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads checkout" ON public.checkout_orders FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE INDEX checkout_orders_subscription_idx ON public.checkout_orders(subscription_id);
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO public.profiles(id,email,name,plan,expires_at) VALUES(new.id,new.email,left(coalesce(new.raw_user_meta_data->>'name',new.email),100),'mensal',NULL);
 INSERT INTO public.user_roles(user_id,role) VALUES(new.id,'user') ON CONFLICT DO NOTHING;
 RETURN new;
END $$;
COMMENT ON TABLE public.checkout_orders IS 'Verified payment claims; sandbox orders never grant private book access. Tokens stored only as SHA-256 hashes.';