begin;
revoke insert, update on public.movies from public, anon, authenticated;
drop policy if exists movies_insert_authenticated on public.movies;
update public.movies set poster_url = null
where poster_url is not null and poster_url !~ '^https://image[.]tmdb[.]org/t/p/(w[0-9]+|original)/[a-zA-Z0-9]+[.](jpg|png|webp)$';
alter table public.movies add constraint movies_tmdb_poster_url_check
check (poster_url is null or poster_url ~ '^https://image[.]tmdb[.]org/t/p/(w[0-9]+|original)/[a-zA-Z0-9]+[.](jpg|png|webp)$');
commit;
