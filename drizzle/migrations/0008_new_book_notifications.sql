CREATE TABLE public.book_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
 title text NOT NULL,
 author text,
 created_at timestamptz NOT NULL DEFAULT now(),
 read_at timestamptz,
 UNIQUE (user_id, book_id)
);
GRANT SELECT ON public.book_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.book_notifications TO authenticated;
GRANT ALL ON public.book_notifications TO service_role;
ALTER TABLE public.book_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own book notices" ON public.book_notifications FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE POLICY "mark own book notices read" ON public.book_notifications FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.has_access(auth.uid())) WITH CHECK (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE INDEX book_notifications_inbox ON public.book_notifications(user_id, created_at DESC);
CREATE OR REPLACE FUNCTION public.notify_new_book() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.book_notifications(user_id, book_id, title, author)
 SELECT id, NEW.id, NEW.title, NEW.author FROM public.profiles;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_new_book() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER notify_new_book AFTER INSERT ON public.books FOR EACH ROW EXECUTE FUNCTION public.notify_new_book();