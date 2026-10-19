CREATE TABLE public.reading_activity (
 id uuid PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
 seconds integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
 pages integer[] NOT NULL DEFAULT '{}',
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.reading_activity TO authenticated;
GRANT ALL ON public.reading_activity TO service_role;
ALTER TABLE public.reading_activity ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own activity read" ON public.reading_activity FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "own activity insert" ON public.reading_activity FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE POLICY "own activity update" ON public.reading_activity FOR UPDATE TO authenticated USING (user_id = auth.uid() AND public.has_access(auth.uid())) WITH CHECK (user_id = auth.uid() AND public.has_access(auth.uid()));
CREATE INDEX reading_activity_profile_book ON public.reading_activity(user_id, book_id);
CREATE POLICY "admin read progress" ON public.reading_progress FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));