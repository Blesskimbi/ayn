-- ============================================================================
-- Move the homepage's hardcoded content into the tables that now drive it.
--
-- events, posts and testimonials were never seeded, so wiring the homepage to
-- the database would have emptied three sections. This lifts what was in
-- app/src/data/content.js into real rows, so the page looks the same and the
-- content becomes editable from the dashboard instead of from source.
--
-- Re-runnable. events and posts key on their unique slug; testimonials have
-- no natural key, so they are guarded on the quote text.
--
-- image_path keeps the app-relative /img/… paths the bundle already ships.
-- publicMediaUrl() passes those through untouched and only resolves bare
-- keys against the public-media bucket, so nothing has to be re-uploaded.
-- Replacing one is an ordinary image upload from the dashboard.
--
-- NOT migrated: the five team members under `team` in content.js. Those are
-- fabricated people with illustrated portraits, and seeding them would make
-- invented staff look like real records. public.leadership stays empty for
-- AYN's actual team to be entered through the dashboard.
-- ============================================================================

-- ------------------------------------------------------------------ events --
-- starts_at is deliberately null: the current cards say "Applications open",
-- "Monthly" and "Quarterly" rather than carrying real dates. The cadence goes
-- in the summary and an administrator sets real dates from the dashboard,
-- which is when they start appearing in the "upcoming" count.
insert into public.events (title, slug, summary, image_path, status)
values
  ('Second Reading Cohort — Call for Participants',
   'second-reading-cohort-call-for-participants',
   'Applications open. Join the next three-month cohort.',
   '/img/istockphoto-1973375007-612x612-1.jpg',
   'published'),
  ('Employability Clinic: CVs, Cover Letters and Interviews',
   'employability-clinic-cvs-cover-letters-interviews',
   'Runs monthly. Practical sessions on applications and interviews.',
   '/img/istockphoto-1154913526-612x612-1.jpg',
   'published'),
  ('AYN Debate Night: Youth Employment Across Africa',
   'ayn-debate-night-youth-employment-across-africa',
   'Held quarterly. Open conversation on work and opportunity.',
   '/img/istockphoto-1081980266-612x612-1.jpg',
   'published')
on conflict (slug) do nothing;

-- ------------------------------------------------------------------- posts --
insert into public.posts (title, slug, excerpt, image_path, category, status, published_at)
values
  ('What Thirty Young Africans Learned Reading Together for Three Months',
   'what-thirty-young-africans-learned-reading-together',
   'Notes from the first cohort: what changed, and what we would do differently.',
   '/img/ca-2.png',
   'Reading',
   'published',
   now() - interval '21 days'),
  ('Writing a CV That Gets Read: Lessons From Our Skills Sessions',
   'writing-a-cv-that-gets-read',
   'The patterns we saw again and again across dozens of reviewed CVs.',
   '/img/WhatsApp-Image-2024-11-30-at-15.10.07-768x576.jpeg',
   'Employability',
   'published',
   now() - interval '14 days'),
  ('Why Reading Culture Matters for Youth Employability',
   'why-reading-culture-matters-for-youth-employability',
   'The link between a reading habit and the skills employers actually ask for.',
   '/img/DSC_9307-768x986.jpg',
   'Community',
   'published',
   now() - interval '7 days')
on conflict (slug) do nothing;

-- ------------------------------------------------------------ testimonials --
-- Attributed to "Cohort Member" exactly as the site already shows them: these
-- are real quotes from the first cohort, published without names.
insert into public.testimonials (author_name, author_role, quote, media_type, rating, is_published, sort_order)
select v.author_name, v.author_role, v.quote, 'text', 5, true, v.sort_order
  from (values
    ('Cohort Member', 'First reading cohort',
     'The cohort gave me a reading habit I had wanted for years but never managed on my own.', 1),
    ('Cohort Member', 'First reading cohort',
     'The CV and interview sessions were the first practical career help I had ever received. I walked into my next interview prepared.', 2),
    ('Cohort Member', 'First reading cohort',
     'Meeting young people from five other countries changed how I think about my own work and what is possible.', 3)
  ) as v(author_name, author_role, quote, sort_order)
 where not exists (
   select 1 from public.testimonials t where t.quote = v.quote
 );
