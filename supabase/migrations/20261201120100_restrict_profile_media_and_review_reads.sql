begin;

update storage.buckets set public = false where id = 'profile-media';

revoke select on public.movie_reviews from public, anon, authenticated;
grant select (id, tmdb_id, display_name, rating, comment, contains_spoilers, created_at, updated_at)
on public.movie_reviews to authenticated;

drop policy reviews_read_community on public.movie_reviews;
create policy reviews_read_own on public.movie_reviews for select to authenticated
using (exists (
  select 1 from public.watched_movies w
  where w.id = movie_reviews.id and w.user_id = (select auth.uid())
));

create or replace function public.movie_review_summary(p_tmdb_id bigint)
returns table (average_rating numeric, review_count bigint)
language sql stable security invoker set search_path = '' as $$
  select round(avg(r.rating)::numeric, 1), count(*)
  from public.public_movie_reviews r where r.tmdb_id = p_tmdb_id;
$$;

commit;
