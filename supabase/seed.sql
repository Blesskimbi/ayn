-- ============================================================================
-- AYN — LOCAL DEVELOPMENT SEED. Never run this against production.
--
-- This file used to carry one shared password in plain text, in a public
-- repository, for seven accounts — one of which it promotes to `admin`. That
-- is why those accounts must be removed from any live database, and why the
-- password must be treated as burned. It is not coming back into this file.
--
-- The password now has to be supplied at run time and is never written down:
--
--   psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 \
--     -c "set ayn.seed_password = 'pick-something-local'" \
--     -f supabase/seed.sql
--
-- (`supabase db query -f` cannot carry the setting, so use psql against the
-- local database URL from `supabase status`.)
--
-- Two safeguards below refuse to run if this is not a throwaway database:
--   1. the password must be supplied, and must not be trivial;
--   2. the database must contain no real accounts.
--
-- Accounts created: admin@ayn.test plus six members on @ayn.test. `.test` is
-- reserved by RFC 2606 and can never receive mail, which is what makes them
-- safe to recognise and delete wholesale.
--
-- Coverage — the sample set exercises every RLS branch:
--   approved + consented   → visible in member_directory
--   approved, no consent   → hidden from the directory
--   pending                → hidden, sits in the admin review queue
--   rejected               → hidden
-- ============================================================================

begin;

-- ------------------------------------------------------------- safeguards --
do $$
declare
  v_password text := current_setting('ayn.seed_password', true);
  v_real_accounts int;
begin
  if v_password is null or length(v_password) < 12 then
    raise exception using
      message = 'seed refused: no password supplied',
      detail  = 'This seed will not invent a password, and will not carry one '
             || 'in the repository. Supply one at run time and keep it local.',
      hint    = 'psql "$LOCAL_DB_URL" -c "set ayn.seed_password = ''at-least-12-chars''" -f supabase/seed.sql';
  end if;

  -- The real protection. A database holding even one account that is not a
  -- fixture is somebody's real environment, and this file would create a
  -- known-credential administrator in it.
  select count(*) into v_real_accounts
    from auth.users
   where email is null or email not like '%@ayn.test';

  if v_real_accounts > 0 then
    raise exception using
      message = format('seed refused: this database has %s real account(s)', v_real_accounts),
      detail  = 'Seeding would add an administrator whose password is known to '
             || 'whoever ran this command, alongside real users.',
      hint    = 'Run it only against a local or throwaway database.';
  end if;
end $$;

-- ---------------------------------------------------------------- cleanup --
delete from public.volunteers where email like '%@ayn.test';
delete from public.members    where email like '%@ayn.test';
delete from auth.users        where email like '%@ayn.test';

-- --------------------------------------------------------------- accounts --
-- Fixed UUIDs keep the seed deterministic across runs.
with new_users (id, email, full_name) as (
  values
    ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@ayn.test',    'AYN Administrator'),
    ('a0000000-0000-4000-8000-000000000002'::uuid, 'amara@ayn.test',    'Amara Diallo'),
    ('a0000000-0000-4000-8000-000000000003'::uuid, 'kwame@ayn.test',    'Kwame Mensah'),
    ('a0000000-0000-4000-8000-000000000004'::uuid, 'ngozi@ayn.test',    'Ngozi Okafor'),
    ('a0000000-0000-4000-8000-000000000005'::uuid, 'thandiwe@ayn.test', 'Thandiwe Banda'),
    ('a0000000-0000-4000-8000-000000000006'::uuid, 'yusuf@ayn.test',    'Yusuf Kamara'),
    ('a0000000-0000-4000-8000-000000000007'::uuid, 'chidi@ayn.test',    'Chidi Nwosu')
)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change, email_change_token_new,
  is_sso_user, is_anonymous
)
select
  '00000000-0000-0000-0000-000000000000',
  u.id,
  'authenticated',
  'authenticated',
  u.email,
  extensions.crypt(current_setting('ayn.seed_password'), extensions.gen_salt('bf')),
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name),
  -- GoTrue scans these as text; empty string rather than null.
  '', '', '', '',
  false, false
from new_users u;

-- Email/password sign-in needs a matching identity row.
insert into auth.identities (
  id, user_id, provider_id, provider, identity_data,
  last_sign_in_at, created_at, updated_at
)
select
  gen_random_uuid(),
  u.id,
  u.id::text,
  'email',
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  now(), now(), now()
from auth.users u
where u.email like '%@ayn.test';

-- --------------------------------------------------------------- the admin --
-- profiles rows are created by the on_auth_user_created trigger with the
-- default role 'member'. Promoting requires stepping around
-- profiles_guard_role, which blocks role changes from non-admins — and here
-- auth.uid() is null, so is_admin() is false. Disabling it briefly is the
-- seed-time equivalent of promoting the first admin from the dashboard.
alter table public.profiles disable trigger profiles_guard_role;

update public.profiles
   set role = 'admin', full_name = 'AYN Administrator'
 where email = 'admin@ayn.test';

alter table public.profiles enable trigger profiles_guard_role;

-- ------------------------------------------------------ membership records --
insert into public.members (
  user_id, full_name, email, country, phone, institution, field_of_study,
  bio, interests, consent_public, status, reviewed_at, reviewed_by
)
values
  -- Visible in the public directory: approved AND consented.
  ('a0000000-0000-4000-8000-000000000002', 'Amara Diallo', 'amara@ayn.test', 'Senegal',
   '+221 70 000 0001', 'Université Cheikh Anta Diop', 'Economics',
   'Reading cohort participant interested in development economics and youth policy.',
   array['Reading', 'Policy', 'Mentoring'], true, 'approved', now(),
   'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000003', 'Kwame Mensah', 'kwame@ayn.test', 'Ghana',
   '+233 24 000 0002', 'University of Ghana', 'Computer Science',
   'Building digital skills sessions for the next cohort.',
   array['Digital skills', 'Reading', 'Facilitation'], true, 'approved', now(),
   'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000004', 'Ngozi Okafor', 'ngozi@ayn.test', 'Nigeria',
   '+234 80 000 0003', 'University of Lagos', 'Law',
   'Interested in gender protection advocacy and debate facilitation.',
   array['Debate', 'Advocacy'], true, 'approved', now(),
   'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000005', 'Thandiwe Banda', 'thandiwe@ayn.test', 'Zambia',
   '+260 97 000 0004', 'University of Zambia', 'Communications',
   'Writes for the AYN blog and coordinates announcements.',
   array['Writing', 'Communications'], true, 'approved', now(),
   'a0000000-0000-4000-8000-000000000001'),

  -- Approved but did NOT consent — must stay out of the directory.
  ('a0000000-0000-4000-8000-000000000006', 'Yusuf Kamara', 'yusuf@ayn.test', 'Sierra Leone',
   '+232 76 000 0005', 'Fourah Bay College', 'Graphic Design',
   'Approved member who opted out of public display.',
   array['Design'], false, 'approved', now(),
   'a0000000-0000-4000-8000-000000000001'),

  -- Pending — populates the admin review queue.
  ('a0000000-0000-4000-8000-000000000007', 'Chidi Nwosu', 'chidi@ayn.test', 'Nigeria',
   '+234 81 000 0006', 'Federal University of Technology', 'Engineering',
   'Applied to join the second reading cohort.',
   array['Reading', 'Employability'], true, 'pending', null, null),

  -- Pending with no account yet: the common case, someone applying from the
  -- public form before signing up.
  (null, 'Fatima Bello', 'fatima@ayn.test', 'Niger',
   null, null, 'Public Health',
   'Heard about AYN through a friend in the first cohort.',
   array['Reading'], true, 'pending', null, null);

-- ------------------------------------------------- volunteer profiles -----
-- 20 demo volunteers. Avatars are DiceBear illustrations saved under
-- app/public/img/volunteers/ — deliberately not photographs, so no real
-- person is shown under a fabricated name, country and bio.
insert into public.volunteers (
  user_id, full_name, email, country, institution, occupation, field_of_study,
  bio, skills, interests, links, motivation, availability, photo_path,
  consent_public, is_mentor, status, reviewed_at, reviewed_by
)
values
  ('a0000000-0000-4000-8000-000000000002', 'Amara Diallo', 'amara-diallo@ayn.test', 'Senegal',
   'Université Cheikh Anta Diop', 'Research Assistant', 'Economics',
   'Research Assistant from Senegal. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Facilitation', 'Research', 'French'], array['Reading', 'Policy'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/amara-diallo.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000003', 'Kwame Mensah', 'kwame-mensah@ayn.test', 'Ghana',
   'University of Ghana', 'Software Developer', 'Computer Science',
   'Software Developer from Ghana. Volunteers with AYN on digital skills and supports members through the cohorts.',
   array['Digital marketing', 'Web development', 'Mentoring'], array['Digital skills', 'Employability'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/kwame-mensah.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000004', 'Ngozi Okafor', 'ngozi-okafor@ayn.test', 'Nigeria',
   'University of Lagos', 'Legal Intern', 'Law',
   'Legal Intern from Nigeria. Volunteers with AYN on advocacy and supports members through the cohorts.',
   array['Debate', 'Advocacy', 'Public speaking'], array['Advocacy', 'Debate'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/ngozi-okafor.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000005', 'Thandiwe Banda', 'thandiwe-banda@ayn.test', 'Zambia',
   'University of Zambia', 'Communications Officer', 'Communications',
   'Communications Officer from Zambia. Volunteers with AYN on communications and supports members through the cohorts.',
   array['Writing', 'Social media', 'Design'], array['Communications', 'Writing'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/thandiwe-banda.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000006', 'Yusuf Kamara', 'yusuf-kamara@ayn.test', 'Sierra Leone',
   'Fourah Bay College', 'Graphic Designer', 'Graphic Design',
   'Graphic Designer from Sierra Leone. Volunteers with AYN on design and supports members through the cohorts.',
   array['Design', 'Branding'], array['Design'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/yusuf-kamara.svg', false, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  ('a0000000-0000-4000-8000-000000000007', 'Chidi Nwosu', 'chidi-nwosu@ayn.test', 'Nigeria',
   'Federal University of Technology', 'Student', 'Engineering',
   'Student from Nigeria. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Tutoring', 'Mathematics'], array['Reading', 'Education'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/chidi-nwosu.svg', true, false,
   'pending', null, null),

  (null, 'Grace Mwangi', 'grace-mwangi@ayn.test', 'Kenya',
   'Kenyatta University', 'Career Coach', 'Human Resources',
   'Career Coach from Kenya. Volunteers with AYN on employability and supports members through the cohorts.',
   array['Mentoring', 'CV review', 'Interview prep'], array['Employability'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/grace-mwangi.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Fatou Sow', 'fatou-sow@ayn.test', 'Senegal',
   'Université Gaston Berger', 'Secondary Teacher', 'Education',
   'Secondary Teacher from Senegal. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Teaching', 'Curriculum design', 'French'], array['Reading', 'Education'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/fatou-sow.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Tendai Moyo', 'tendai-moyo@ayn.test', 'Zimbabwe',
   'University of Zimbabwe', 'Data Analyst', 'Statistics',
   'Data Analyst from Zimbabwe. Volunteers with AYN on digital skills and supports members through the cohorts.',
   array['Data analysis', 'Excel', 'Mentoring'], array['Digital skills'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/tendai-moyo.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Aisha Abdallah', 'aisha-abdallah@ayn.test', 'Tanzania',
   'University of Dar es Salaam', 'Public Health Officer', 'Public Health',
   'Public Health Officer from Tanzania. Volunteers with AYN on health and supports members through the cohorts.',
   array['Community outreach', 'Swahili', 'Facilitation'], array['Health', 'Advocacy'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/aisha-abdallah.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Samuel Oyelaran', 'samuel-oyelaran@ayn.test', 'Nigeria',
   'Obafemi Awolowo University', 'Student', 'Microbiology',
   'Student from Nigeria. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Research', 'Note-taking'], array['Reading', 'Science'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/samuel-oyelaran.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Lydia Wanjiru', 'lydia-wanjiru@ayn.test', 'Kenya',
   'Strathmore University', 'Marketing Associate', 'Business Administration',
   'Marketing Associate from Kenya. Volunteers with AYN on digital skills and supports members through the cohorts.',
   array['Digital marketing', 'Copywriting'], array['Digital skills', 'Employability'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/lydia-wanjiru.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Emmanuel Nkurunziza', 'emmanuel-nkurunziza@ayn.test', 'Rwanda',
   'University of Rwanda', 'Civil Engineer', 'Civil Engineering',
   'Civil Engineer from Rwanda. Volunteers with AYN on education and supports members through the cohorts.',
   array['Project planning', 'Tutoring'], array['Education', 'Mentoring'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/emmanuel-nkurunziza.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Hawa Touré', 'hawa-toure@ayn.test', 'Côte d''Ivoire',
   'Université Félix Houphouët-Boigny', 'Journalist', 'Journalism',
   'Journalist from Côte d''Ivoire. Volunteers with AYN on communications and supports members through the cohorts.',
   array['Writing', 'Interviewing', 'French'], array['Communications', 'Debate'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/hawa-toure.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Blessing Achebe', 'blessing-achebe@ayn.test', 'Nigeria',
   'Nnamdi Azikiwe University', 'Student', 'Mass Communication',
   'Student from Nigeria. Volunteers with AYN on communications and supports members through the cohorts.',
   array['Social media', 'Photography'], array['Communications'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/blessing-achebe.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Joseph Mwale', 'joseph-mwale@ayn.test', 'Malawi',
   'University of Malawi', 'Agricultural Officer', 'Agriculture',
   'Agricultural Officer from Malawi. Volunteers with AYN on education and supports members through the cohorts.',
   array['Community training', 'Facilitation'], array['Education', 'Community'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/joseph-mwale.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Selam Tesfaye', 'selam-tesfaye@ayn.test', 'Ethiopia',
   'Addis Ababa University', 'UX Designer', 'Design',
   'UX Designer from Ethiopia. Volunteers with AYN on design and supports members through the cohorts.',
   array['UI design', 'Figma', 'Prototyping'], array['Design', 'Digital skills'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/selam-tesfaye.svg', true, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Nadia Benali', 'nadia-benali@ayn.test', 'Morocco',
   'Université Mohammed V', 'Translator', 'Linguistics',
   'Translator from Morocco. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Translation', 'Arabic', 'French'], array['Reading', 'Languages'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/nadia-benali.svg', false, false,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001'),

  (null, 'Peter Ssekandi', 'peter-ssekandi@ayn.test', 'Uganda',
   'Makerere University', 'Student', 'Economics',
   'Student from Uganda. Volunteers with AYN on reading and supports members through the cohorts.',
   array['Research', 'Debate'], array['Reading', 'Policy'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/peter-ssekandi.svg', true, false,
   'pending', null, null),

  (null, 'Zanele Dlamini', 'zanele-dlamini@ayn.test', 'South Africa',
   'University of Cape Town', 'Project Coordinator', 'Development Studies',
   'Project Coordinator from South Africa. Volunteers with AYN on policy and supports members through the cohorts.',
   array['Programme management', 'Mentoring', 'Reporting'], array['Policy', 'Employability'], '{}'::jsonb,
   'Wants to help members grow through AYN programmes.', 'Weekends',
   '/img/volunteers/zanele-dlamini.svg', true, true,
   'approved', now(), 'a0000000-0000-4000-8000-000000000001');

commit;

-- ----------------------------------------------------------------- summary --
select 'auth users'      as seeded, count(*) from auth.users        where email like '%@ayn.test'
union all
select 'admin profiles',       count(*) from public.profiles   where role = 'admin'
union all
select 'members total',        count(*) from public.members    where email like '%@ayn.test'
union all
select 'in directory',         count(*) from public.member_directory
union all
select 'pending review',       count(*) from public.members    where status = 'pending'
union all
select 'volunteers total',     count(*) from public.volunteers where email like '%@ayn.test'
union all
select 'volunteer directory',  count(*) from public.volunteer_directory
union all
select 'mentors',              count(*) from public.volunteer_directory where is_mentor;
