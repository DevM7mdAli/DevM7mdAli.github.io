-- Regroup skills into the six stack layers the Skills section draws, top to
-- bottom: what users touch first down to the languages under everything.
-- Groups are matched by slug, never by id (ids are identity-generated), so the
-- migration is safe to re-run.

begin;

-- Reuse the three existing groups so their ids (and any admin edits) survive.
update skill_groups set slug = 'interface', name_en = 'Interface', name_ar = 'الواجهات', sort_order = 0
  where slug = 'frameworks';
update skill_groups set name_en = 'Data', name_ar = 'البيانات', sort_order = 3
  where slug = 'data';
update skill_groups set name_en = 'Languages', name_ar = 'اللغات', sort_order = 5
  where slug = 'languages';

-- direction/speed_s only drove the old marquee; they keep valid values so the
-- admin form and its check constraints are untouched.
insert into skill_groups (slug, name_en, name_ar, sort_order, direction, speed_s) values
  ('mobile',   'Mobile',       'الجوّال',                   1, 'right', 40),
  ('services', 'Services',     'الخدمات',                   2, 'left',  40),
  ('tooling',  'Tooling & AI', 'الأدوات والذكاء الاصطناعي', 4, 'right', 40)
on conflict (slug) do update
  set name_en = excluded.name_en, name_ar = excluded.name_ar, sort_order = excluded.sort_order;

-- Each skill to its layer; within a layer, most-shipped first.
update skills s
set group_id = g.id, sort_order = m.ord
from (values
  ('Next.js', 'interface', 1), ('Tailwind CSS', 'interface', 2), ('React JS', 'interface', 3),
  ('Angular', 'interface', 4), ('Web Components', 'interface', 5), ('Vue', 'interface', 6),
  ('Expo', 'mobile', 10), ('React Native', 'mobile', 11), ('Flutter', 'mobile', 12),
  ('NestJS', 'services', 20), ('FastAPI', 'services', 21), ('Express JS', 'services', 22),
  ('Strapi', 'services', 23), ('tRPC', 'services', 24), ('Flask', 'services', 25),
  ('Firestore', 'data', 30), ('Prisma', 'data', 31), ('PostgreSQL', 'data', 32),
  ('Drizzle ORM', 'data', 33), ('Redis', 'data', 34), ('MinIO', 'data', 35),
  ('MySQL', 'data', 36), ('SQLite', 'data', 37), ('MongoDB', 'data', 38),
  ('Docker', 'tooling', 40), ('Postman', 'tooling', 41), ('Git', 'tooling', 42),
  ('Gemini', 'tooling', 43), ('Vite', 'tooling', 44),
  ('TypeScript', 'languages', 50), ('JavaScript', 'languages', 51), ('HTML5', 'languages', 52),
  ('Python', 'languages', 53), ('Dart', 'languages', 54), ('PHP', 'languages', 55), ('CSS3', 'languages', 56)
) as m(name, slug, ord)
join skill_groups g on g.slug = m.slug
where s.name = m.name;

commit;
