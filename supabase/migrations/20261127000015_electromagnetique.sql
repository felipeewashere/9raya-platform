-- New module: Électromagnétique (chapter 1 Magnétostatique), with its own card colour.
insert into public.courses (semester_id, slug, title, short_title, description, color, status, position, sequential)
select s.id, 'electromagnetique', 'Électromagnétique', 'Électromag', 'Magnétostatique : courants, Biot et Savart, théorème d''Ampère, dipôle magnétique, force de Laplace et énergie magnétique.', '#e5243b', 'published', 7, false
from public.semesters s
where s.slug = 's1'
on conflict (slug) do nothing;
