-- ============================================================================
-- Remove the seeded demo content from the live database.
--
-- Why
-- ---
-- supabase/seed.sql populated the site with fixtures so the layout could be
-- reviewed before AYN had real people in it: 20 invented ambassadors with
-- fabricated names, countries, occupations and biographies, illustrated
-- DiceBear portraits, and matching membership applications. 18 of them are
-- published and publicly readable right now, through public.volunteer_directory
-- and public.member_directory, which means a search engine would index
-- fictional people as African Youth Nexus ambassadors.
--
-- Safety
-- ------
-- Every fixture address ends in @ayn.test. `.test` is reserved by RFC 2606 and
-- can never be a real address, so this predicate cannot match a genuine
-- applicant or ambassador no matter who signs up later. Nothing here touches
-- a row that a real person created.
--
-- Reversibility
-- -------------
-- The deleted rows are fixtures and can be recreated at any time by running
-- supabase/seed.sql again. The testimonials are only unpublished, never
-- deleted — see the note on that block.
-- ============================================================================

begin;

-- ------------------------------------------------------- demo ambassadors --
-- Removes the names, biographies, skills, links and the photo_path pointing at
-- the illustrated portraits in one go. The portrait files themselves are
-- deleted from app/public/img/volunteers/ in the same commit.
delete from public.volunteers
 where email like '%@ayn.test';

-- --------------------------------------------------- demo membership rows --
-- public.member_directory is a public view over public.members, so these are
-- readable over the REST API even though no page renders them today.
delete from public.members
 where email like '%@ayn.test';

-- --------------------------------------------------------- demo accounts --
-- The fixture auth users exist only to own the rows deleted above. They are
-- not reachable from any public endpoint, but leaving orphaned accounts that
-- can still sign in is worse than removing them. ON DELETE SET NULL / CASCADE
-- on the referencing tables handles the rest.
delete from auth.users
 where email like '%@ayn.test';

-- ----------------------------------------------------- seeded testimonials --
-- These three are UNPUBLISHED, not deleted, because the repository contradicts
-- itself about them: the seed migration that inserted them calls them "real
-- quotes from the first cohort, published without names", while
-- app/src/data/content.js carries the same three strings under `demo: true`
-- with the comment "DEMO - written to exercise the reference card". One of
-- those is wrong and the difference matters.
--
-- Unpublishing takes them off the public site immediately, which is what was
-- asked, without destroying something that may be genuine feedback from real
-- cohort members. If AYN confirms they are invented, delete them; if they are
-- real, flip is_published back to true in the admin console.
update public.testimonials
   set is_published = false
 where quote in (
   'The cohort gave me a reading habit I had wanted for years but never managed on my own.',
   'The CV and interview sessions were the first practical career help I had ever received. I walked into my next interview prepared.',
   'Meeting young people from five other countries changed how I think about my own work and what is possible.'
 );

commit;

-- ============================================================================
-- Deliberately NOT touched
-- ============================================================================
-- public.posts    — the three seeded rows are real article titles AYN intends
--                   to write. They have empty bodies, so the site already
--                   treats them as stubs: noindex, no Article structured data
--                   and absent from sitemap.xml. They become indexable the
--                   moment someone writes them.
-- public.events   — three seeded announcements with no start date. No Event
--                   structured data is emitted without one, so nothing false
--                   is published; they need real dates, not deletion.
-- public.leadership — empty.
-- ============================================================================
