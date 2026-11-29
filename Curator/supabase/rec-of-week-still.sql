-- Rec of the Week still: one backdrop on the shared pick, visible to everyone who can see the board.
-- Run once on existing projects that already have rec-of-week.sql.

alter table public.rec_of_week_submissions
  add column if not exists backdrop_path text;
