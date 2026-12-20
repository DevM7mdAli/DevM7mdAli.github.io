-- Adds flagship/mainstream showcase flags to projects for the sticky-scroll
-- showcase on the homepage.
--
-- Run this in the Supabase SQL Editor once. The frontend gracefully falls back
-- until these columns exist, and enables full persistence in /manage as soon as
-- they are present.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS showcase_image_url text,
  ADD COLUMN IF NOT EXISTS showcase_color text;

CREATE INDEX IF NOT EXISTS projects_is_featured_sort_idx
  ON public.projects (is_featured DESC, sort_order ASC, created_at DESC);
