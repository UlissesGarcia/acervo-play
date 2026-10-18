CREATE TABLE public.book_highlights (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
 page integer NOT NULL CHECK (page > 0),
 text text NOT NULL CHECK (length(text) BETWEEN 1 AND 20000),
 rects jsonb NOT NULL CHECK (jsonb_typeof(rects) = 'array'),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.book_highlights TO authenticated;
GRANT ALL ON public.book_highlights TO service_role;
ALTER TABLE public.book_highlights ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own highlights" ON public.book_highlights FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE POLICY "insert own highlights" ON public.book_highlights FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE POLICY "delete own highlights" ON public.book_highlights FOR DELETE TO authenticated USING (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE INDEX book_highlights_reader_book ON public.book_highlights(user_id, book_id, page);