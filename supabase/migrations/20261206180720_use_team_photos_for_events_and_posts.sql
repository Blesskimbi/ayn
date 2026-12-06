-- ============================================================================
-- Point the Events and Blog cards at AYN's own photographs.
--
-- The seed carried over the stock and legacy images the old bundle shipped
-- (istockphoto-*, ca-2.png, a WhatsApp export, DSC_9307). /img/team now holds
-- real photographs of the community, so the two homepage card sections use
-- those instead. Matched by slug, so re-running is harmless, and an
-- administrator can still replace any one of them from the dashboard.
-- ============================================================================

update public.events as e
set image_path = v.image_path
from (values
  ('second-reading-cohort-call-for-participants', '/img/team/books-cohort.jpg'),
  ('employability-clinic-cvs-cover-letters-interviews', '/img/team/evening-group.jpg'),
  ('ayn-debate-night-youth-employment-across-africa', '/img/team/youth-gathering.jpg')
) as v(slug, image_path)
where e.slug = v.slug;

update public.posts as p
set image_path = v.image_path
from (values
  ('what-thirty-young-africans-learned-reading-together', '/img/team/students-laptops.jpg'),
  ('writing-a-cv-that-gets-read', '/img/team/community-gathering.jpg'),
  ('why-reading-culture-matters-for-youth-employability', '/img/team/art-session.jpg')
) as v(slug, image_path)
where p.slug = v.slug;
