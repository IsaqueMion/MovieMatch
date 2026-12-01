begin;

create view public.public_movie_reviews with (security_barrier = true) as
select r.id, r.tmdb_id,
       case when p.id is not null and not p.is_public then 'Cinéfilo' else r.display_name end as display_name,
       r.rating, r.comment, r.contains_spoilers, r.created_at, r.updated_at,
       case when p.is_public then jsonb_build_object('handle', p.handle, 'avatar_path', p.avatar_path) end as profiles
from public.movie_reviews r
left join public.profiles p on p.id = r.profile_id;

revoke all on public.public_movie_reviews from public, anon, authenticated;
grant select on public.public_movie_reviews to anon, authenticated;

create policy profile_media_read_public on storage.objects for select to anon, authenticated
using (
  bucket_id = 'profile-media'
  and exists (
    select 1 from public.profiles p
    where p.is_public and (p.avatar_path = name or p.cover_path = name)
  )
);

commit;
