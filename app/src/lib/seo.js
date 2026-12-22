/**
 * One source of truth for every piece of metadata the site emits.
 *
 * Imported by two very different callers, so it must stay dependency-free and
 * free of browser or Vite globals:
 *
 *   1. `useSeo` (runtime) applies a meta object to document.head.
 *   2. scripts/prerender.mjs (build, plain Node) turns the same meta object
 *      into static <head> HTML and into sitemap.xml.
 *
 * Metadata is therefore described once per page and rendered twice, so the
 * prerendered HTML a crawler reads and the DOM a browser ends up with cannot
 * drift apart.
 */

export const SITE_URL = 'https://africanyouthnexus.org';
export const SITE_NAME = 'African Youth Nexus';
export const SITE_SHORT = 'AYN';
export const LOCALE = 'en';

/**
 * Default social-share image. A real photograph from the first cohort rather
 * than a branded card: AYN has no 1200x630 artwork yet, and inventing one is
 * a design decision, not an SEO one. 1199x799 is the widest image on the
 * site, so it crops least badly in the 1.91:1 slot.
 */
export const DEFAULT_IMAGE = '/img/team/community-gathering.jpg';
export const DEFAULT_IMAGE_SIZE = { width: 1199, height: 799 };
export const LOGO = '/img/ayn-logo.jpeg';

/**
 * Verified organisation details: the one place they are written down.
 *
 * data/content.js reads its contact fields and social links from here, so the
 * footer, the top bar, the contact panel, the Organization schema and the
 * page metadata cannot disagree with each other. Change a detail here and it
 * changes everywhere.
 *
 * Nothing in here may be guessed. Supplied by AYN and verified:
 */
export const ORG = {
  name: SITE_NAME,
  alternateName: 'AYN',
  email: 'africanyouthnexus@gmail.com',
  telephone: '+237 678 20 81 00',
  /** Head office. There is no verified street address, so none is published. */
  country: 'Cameroon',
  countryCode: 'CM',
  /** AYN's official slogan. data/content.js reads it as site.tagline. */
  slogan: 'Connect. Empower. Impact.',
  description:
    'African Youth Nexus (AYN) is a youth-led Pan-African development initiative that connects, '
    + 'equips and empowers young Africans through educational and literacy development, '
    + 'employability development and social impact initiatives.',
  areaServed: 'Africa',

  /**
   * Official accounts only. `icon` matches the lucide component map in
   * components/Chrome.jsx; a blank url means the account does not exist yet
   * and the icon is simply not rendered.
   */
  socials: [
    { label: 'Instagram', icon: 'Instagram', url: 'https://www.instagram.com/africanyouthnexus.1/' },
    { label: 'Facebook', icon: 'Facebook', url: 'https://www.facebook.com/profile.php?id=61593296912530' },
    { label: 'LinkedIn', icon: 'Linkedin', url: '' },
  ],

  // Still unverified, so still absent from the schema: foundingDate, street
  // address, city or regional offices, any second phone number, and legal
  // registration status. Add them here once AYN supplies them.
};

/**
 * AYN's founder, for the Person schema on /founder.
 *
 * Here rather than in data/content.js because content.js already imports this
 * file for ORG, so the dependency only runs one way. content.js reads these
 * back out for the page copy, which is why her name is written once.
 *
 * Verified and supplied by AYN. Nothing in here may be guessed: a jobTitle or
 * an affiliation in schema is a published claim about a real person.
 */
export const FOUNDER = {
  name: 'Shey Courage Gooh',
  jobTitle: 'President & Founder',
  nationality: 'Cameroonian',
  country: 'Cameroon',
  /** Where she studies. Named in the profile text as well. */
  affiliation: 'University of Dschang',
  image: '/img/founder/founder-portrait.jpeg',
  description:
    'Cameroonian pharmacy student, youth advocate and founder of African Youth Nexus, '
    + 'working on education, leadership, employability and social impact for young Africans.',
  // Absent until AYN supplies them: date of birth, personal social profiles,
  // any email or phone of her own.
};

/** Official profile URLs, for Organization.sameAs. Blank entries dropped. */
export const SAME_AS = ORG.socials.map((s) => s.url).filter(Boolean);

/** Absolute URL from a site-root path. Leaves full URLs untouched. */
export function abs(path) {
  if (!path) return SITE_URL;
  if (/^https?:\/\//i.test(path)) return path;
  return SITE_URL + (path.startsWith('/') ? path : '/' + path);
}

/* ------------------------------------------------------------------ schema */

export function organizationSchema() {
  const node = {
    '@type': 'Organization',
    '@id': SITE_URL + '/#organization',
    name: ORG.name,
    alternateName: ORG.alternateName,
    slogan: ORG.slogan,
    url: SITE_URL,
    email: ORG.email,
    telephone: ORG.telephone,
    description: ORG.description,
    logo: {
      '@type': 'ImageObject',
      url: abs(LOGO),
      width: 1254,
      height: 1254,
    },
    // Country only. A PostalAddress with nothing but addressCountry is valid
    // and true; a street line would have to be made up.
    address: {
      '@type': 'PostalAddress',
      addressCountry: ORG.countryCode,
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'general enquiries',
      email: ORG.email,
      telephone: ORG.telephone,
      areaServed: ORG.areaServed,
      availableLanguage: ['English'],
    },
    areaServed: { '@type': 'Place', name: ORG.areaServed },
    founder: { '@id': SITE_URL + '/founder#person' },
    knowsAbout: [
      'Youth empowerment',
      'Youth leadership',
      'Employability skills',
      'Digital skills',
      'Reading and literacy',
      'Youth entrepreneurship',
      'Sustainable Development Goal 4',
      'Sustainable Development Goal 8',
    ],
  };
  if (SAME_AS.length) node.sameAs = SAME_AS;
  return node;
}

export function webSiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': SITE_URL + '/#website',
    url: SITE_URL,
    name: SITE_NAME,
    alternateName: SITE_SHORT,
    description: ORG.description,
    inLanguage: LOCALE,
    publisher: { '@id': SITE_URL + '/#organization' },
  };
}

export function webPageSchema({ path, title, description, type = 'WebPage', image }) {
  return {
    '@type': type,
    '@id': abs(path) + '#webpage',
    url: abs(path),
    name: title,
    description,
    inLanguage: LOCALE,
    isPartOf: { '@id': SITE_URL + '/#website' },
    about: { '@id': SITE_URL + '/#organization' },
    ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: abs(image) } } : {}),
  };
}

/** `items` is [{ name, path }], ordered from the site root inwards. */
export function breadcrumbSchema(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: abs(item.path),
    })),
  };
}

/**
 * Article node for a blog post.
 *
 * `author` is the organisation, not a person: public.posts.author_id points at
 * auth.users, which anon cannot read, and no byline is published anywhere on
 * the page. Naming a person here would be an invented credential.
 */
export function articleSchema(post) {
  const path = '/blog/' + post.slug;
  return {
    '@type': 'BlogPosting',
    '@id': abs(path) + '#article',
    mainEntityOfPage: { '@id': abs(path) + '#webpage' },
    headline: post.title,
    ...(post.excerpt ? { description: post.excerpt } : {}),
    ...(post.image_path ? { image: abs(post.image_path) } : {}),
    ...(post.published_at ? { datePublished: post.published_at } : {}),
    ...(post.updated_at ? { dateModified: post.updated_at } : {}),
    ...(post.category ? { articleSection: post.category } : {}),
    inLanguage: LOCALE,
    author: { '@id': SITE_URL + '/#organization' },
    publisher: { '@id': SITE_URL + '/#organization' },
    isPartOf: { '@id': SITE_URL + '/#website' },
  };
}

/** Published, opted-in ambassador profile. */
export function personSchema(v) {
  const path = '/volunteers/' + v.id;
  return {
    '@type': 'Person',
    '@id': abs(path) + '#person',
    name: v.full_name,
    url: abs(path),
    ...(v.bio ? { description: v.bio } : {}),
    ...(v.occupation ? { jobTitle: v.occupation } : {}),
    ...(v.country ? { homeLocation: { '@type': 'Place', name: v.country } } : {}),
    ...(v.institution ? { affiliation: { '@type': 'Organization', name: v.institution } } : {}),
    memberOf: { '@id': SITE_URL + '/#organization' },
  };
}

/**
 * The founder, for /founder.
 *
 * Separate from personSchema(): that one describes a published volunteer row
 * at /volunteers/:id, this one describes a written profile page and says she
 * founded the organisation, which is the fact worth publishing.
 */
export function founderSchema() {
  const path = '/founder';
  return {
    '@type': 'Person',
    '@id': abs(path) + '#person',
    name: FOUNDER.name,
    url: abs(path),
    image: abs(FOUNDER.image),
    jobTitle: FOUNDER.jobTitle,
    description: FOUNDER.description,
    nationality: { '@type': 'Country', name: FOUNDER.country },
    homeLocation: { '@type': 'Place', name: FOUNDER.country },
    // affiliation, not alumniOf: she is a current student, not a graduate.
    affiliation: { '@type': 'CollegeOrUniversity', name: FOUNDER.affiliation },
    worksFor: { '@id': SITE_URL + '/#organization' },
    memberOf: { '@id': SITE_URL + '/#organization' },
  };
}

/** A published event, only when it has the fields Event actually requires. */
export function eventSchema(e) {
  if (!e || !e.title || !e.starts_at) return null;
  return {
    '@type': 'Event',
    name: e.title,
    startDate: e.starts_at,
    ...(e.ends_at ? { endDate: e.ends_at } : {}),
    ...(e.summary ? { description: e.summary } : {}),
    ...(e.image_path ? { image: abs(e.image_path) } : {}),
    eventStatus: 'https://schema.org/EventScheduled',
    location: e.location
      ? { '@type': 'Place', name: e.location, address: e.location }
      : { '@type': 'VirtualLocation', url: SITE_URL },
    organizer: { '@id': SITE_URL + '/#organization' },
  };
}

/** Wrap schema nodes in a single @graph, which is one script tag per page. */
export function graph(nodes) {
  return { '@context': 'https://schema.org', '@graph': nodes.filter(Boolean) };
}

/* ------------------------------------------------------------- page tables */

const NOINDEX = 'noindex, nofollow';

/**
 * Every route declared in App.jsx appears here exactly once.
 *
 * `index: false` routes are real pages that must work and must not be indexed
 * (sign-in, the member's own profile, the admin console). They still get a
 * title, because a browser tab and a shared link should never read
 * "africanyouthnexus.org".
 */
export const PAGES = {
  '/': {
    title: 'African Youth Nexus (AYN) | Youth Empowerment Across Africa',
    description:
      'AYN is a youth-led Pan-African community helping young Africans build reading, '
      + 'leadership and employability skills. Join a cohort or become an ambassador.',
    image: DEFAULT_IMAGE,
    imageAlt: 'Young Africans together at an AYN community gathering',
    label: 'Home',
  },
  '/ambassadors': {
    title: 'AYN Ambassadors | Our Representatives Across Africa',
    description:
      'Meet the African Youth Nexus country ambassadors. Each one is AYN\'s official '
      + 'representative, leading its activities and programmes in their country.',
    image: DEFAULT_IMAGE,
    imageAlt: 'Young Africans together at an AYN community gathering',
    label: 'Ambassadors',
  },
  '/founder': {
    title: 'Meet the Founder: Shey Courage Gooh | African Youth Nexus',
    description:
      'Shey Courage Gooh is the founder and President of African Youth Nexus, a pharmacy '
      + 'student at the University of Dschang and an award-winning orator from Cameroon.',
    image: '/img/founder/founder-portrait.jpeg',
    imageAlt: 'Shey Courage Gooh, President and Founder of African Youth Nexus',
    label: 'Meet the Founder',
    schemaType: 'ProfilePage',
  },
  '/members': {
    title: 'Our Members | African Youth Nexus',
    description:
      'Registered members of African Youth Nexus from across the continent. Members appear in '
      + 'this directory only if they chose to be listed.',
    image: DEFAULT_IMAGE,
    imageAlt: 'Young Africans together at an AYN community gathering',
    label: 'Members',
  },
  '/about': {
    title: 'About AYN: A Youth-Led Pan-African Association',
    description:
      'African Youth Nexus is a youth-led association based in Cameroon, working across '
      + 'Africa on reading, leadership and employability. Our mission, vision, values.',
    image: '/img/team/group-workshop.jpg',
    imageAlt: 'Young people reading together at an AYN cohort session',
    label: 'About',
    schemaType: 'AboutPage',
  },
  '/programmes': {
    title: 'Programmes: Reading, Skills and Leadership | AYN',
    description:
      'The programmes African Youth Nexus runs for young Africans: reading cohorts, '
      + 'employability and digital skills sessions, and leadership development.',
    image: '/img/team/lecture-hall.jpg',
    imageAlt: 'An AYN digital skills session in progress',
    label: 'Programmes',
    schemaType: 'CollectionPage',
  },
  '/contact': {
    title: 'Contact African Youth Nexus (AYN)',
    description:
      'Contact African Youth Nexus by email or phone, or send the team a message. '
      + 'Head office in Cameroon, working across the continent.',
    image: '/img/team/member-speaking.jpg',
    imageAlt: 'An AYN member addressing the room at a session',
    label: 'Contact',
    schemaType: 'ContactPage',
  },
  '/volunteers': {
    title: 'Our Volunteers | African Youth Nexus',
    description:
      'Meet the AYN ambassadors and mentors who facilitate reading cohorts and mentor '
      + 'members across Africa. Search profiles by country, field or mentor role.',
    image: '/img/team/bench-session.jpg',
    imageAlt: 'AYN members and ambassadors at a youth gathering',
    label: 'Volunteers',
  },
  '/join': {
    title: 'Become a Registered Member | African Youth Nexus (AYN)',
    description:
      'Register as an official member of African Youth Nexus. Membership carries a one-off '
      + 'registration fee and is open to young Africans who want to read more, build practical '
      + 'skills and belong to a Pan-African community.',
    image: '/img/team/books-cohort.jpg',
    imageAlt: 'Books read by the first AYN cohort',
    label: 'Become a Registered Member',
  },
  '/blog': {
    title: 'Blog: Youth Development Across Africa | AYN',
    description:
      'Articles from African Youth Nexus on education, youth leadership, employability, '
      + 'digital skills, entrepreneurship and sustainable development in Africa.',
    image: '/img/team/students-laptops.jpg',
    imageAlt: 'Students working on laptops in an AYN digital skills session',
    label: 'Blog',
    schemaType: 'CollectionPage',
  },
  '/signin': {
    title: 'Sign in | African Youth Nexus',
    description: 'Sign in to your AYN account.',
    index: false,
  },
  '/signup': {
    title: 'Create a free account | African Youth Nexus',
    description:
      'Create a free AYN account and join the general community. Official membership is a '
      + 'separate, paid step.',
    index: false,
  },
  '/forgot-password': {
    title: 'Reset your password | African Youth Nexus',
    description: 'Request a password reset link for your AYN account.',
    index: false,
  },
  '/update-password': {
    title: 'Choose a new password | African Youth Nexus',
    description: 'Set a new password for your AYN account.',
    index: false,
  },
  '/auth/callback': {
    title: 'Signing you in | African Youth Nexus',
    description: 'Completing sign-in.',
    index: false,
  },
  '/profile': {
    title: 'Your account | African Youth Nexus',
    description: 'Your AYN community, membership and volunteering status.',
    index: false,
  },
  '/profile/ambassador': {
    title: 'Your ambassador profile | African Youth Nexus',
    description: 'Manage your AYN ambassador profile. Open to registered members.',
    index: false,
  },
  '/admin': {
    title: 'Admin | African Youth Nexus',
    description: 'AYN administration console.',
    index: false,
  },
};

/** Routes that get a prerendered HTML file and, where indexable, a sitemap row. */
export const STATIC_ROUTES = Object.keys(PAGES);

/**
 * Should this route be offered to search engines in sitemap.xml?
 *
 * Separate from `index`: a page can be perfectly indexable and still not be
 * worth submitting, an empty directory, for instance. Being absent from the
 * sitemap is not a signal to stay out of the index, only the absence of an
 * invitation.
 */
export function inSitemap(path) {
  const page = PAGES[path];
  if (!page) return false;
  return page.index !== false && page.sitemap !== false;
}

/** Meta for one of the fixed routes above. */
export function pageMeta(path) {
  const page = PAGES[path];
  if (!page) return notFoundMeta();

  const nodes = path === '/'
    ? [
        organizationSchema(),
        webSiteSchema(),
        webPageSchema({ path, title: page.title, description: page.description, image: page.image }),
      ]
    : [
        webPageSchema({
          path,
          title: page.title,
          description: page.description,
          image: page.image,
          type: page.schemaType || 'WebPage',
        }),
        breadcrumbSchema([
          { name: 'Home', path: '/' },
          { name: page.label || page.title, path },
        ]),
      ];

  // The founder's page adds the Person it is about, which is what connects
  // her name to AYN for a search engine. mainEntity points the WebPage at it.
  if (path === '/founder') {
    nodes[0].mainEntity = { '@id': abs(path) + '#person' };
    nodes.push(founderSchema());
  }

  return {
    title: page.title,
    description: page.description,
    canonical: path,
    image: page.image || DEFAULT_IMAGE,
    imageAlt: page.imageAlt,
    robots: page.index === false ? NOINDEX : undefined,
    // Private routes carry no structured data: schema describes public content.
    jsonLd: page.index === false ? [] : nodes,
  };
}

export function notFoundMeta() {
  return {
    title: 'Page not found | African Youth Nexus',
    description: 'That page does not exist. Browse the AYN home page instead.',
    robots: NOINDEX,
    jsonLd: [],
  };
}

/** A published post with too little text to be worth indexing. */
export function isStub(post) {
  return !post || !post.body || post.body.trim().length < 400;
}

/**
 * Blog article.
 *
 * A post with an empty body is a published stub, and three exist in the
 * database as seeded placeholders. Indexing those would put thin pages into
 * search results under AYN's name, so a stub is noindex and is kept out of
 * the sitemap until someone writes it.
 */
export function articleMeta(post) {
  const path = '/blog/' + post.slug;
  const thin = isStub(post);
  // Append the site name only when the result still fits in a search result.
  // Past roughly 60 characters the suffix is the half that gets truncated, so
  // it costs characters and shows nothing.
  const suffix = ' | African Youth Nexus';
  const title = post.title.length + suffix.length <= 62 ? post.title + suffix : post.title;
  return {
    title,
    description: post.excerpt || ORG.description,
    canonical: path,
    image: post.image_path || DEFAULT_IMAGE,
    type: 'article',
    robots: thin ? NOINDEX : undefined,
    publishedTime: post.published_at || undefined,
    modifiedTime: post.updated_at || undefined,
    section: post.category || undefined,
    jsonLd: thin
      ? []
      : [
          webPageSchema({ path, title: post.title, description: post.excerpt, image: post.image_path }),
          articleSchema(post),
          breadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Blog', path: '/blog' },
            { name: post.title, path },
          ]),
        ],
  };
}

/** Published ambassador profile. */
export function volunteerMeta(v) {
  const path = '/volunteers/' + v.id;
  const facts = [v.field_of_study || v.occupation, v.country].filter(Boolean).join(' · ');
  const bio = v.bio ? v.bio.trim() : '';
  return {
    title: v.full_name + ' | AYN Ambassador',
    description:
      bio
      || v.full_name + (facts ? ', ' + facts : '')
         + ', a published ambassador profile at African Youth Nexus.',
    canonical: path,
    image: DEFAULT_IMAGE,
    jsonLd: [
      webPageSchema({ path, title: v.full_name, description: bio }),
      personSchema(v),
      breadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Volunteers', path: '/volunteers' },
        { name: v.full_name, path },
      ]),
    ],
  };
}

/* ------------------------------------------------------- head as HTML text */

const esc = (s) =>
  String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * The meta object as <head> markup, for the prerenderer.
 *
 * Every tag carries data-seo so `useSeo` can recognise what the build wrote
 * and replace it on hydration instead of appending a second copy.
 */
export function renderHeadTags(meta) {
  const url = abs(meta.canonical || '/');
  const image = abs(meta.image || DEFAULT_IMAGE);
  const alt = meta.imageAlt || meta.title;
  const tags = [
    '<title data-seo="1">' + esc(meta.title) + '</title>',
    '<meta data-seo="1" name="description" content="' + esc(meta.description) + '">',
    '<meta data-seo="1" name="robots" content="'
      + esc(meta.robots || 'index, follow, max-image-preview:large') + '">',
    meta.canonical ? '<link data-seo="1" rel="canonical" href="' + esc(url) + '">' : '',
    '<meta data-seo="1" property="og:site_name" content="' + esc(SITE_NAME) + '">',
    '<meta data-seo="1" property="og:type" content="' + esc(meta.type || 'website') + '">',
    '<meta data-seo="1" property="og:title" content="' + esc(meta.title) + '">',
    '<meta data-seo="1" property="og:description" content="' + esc(meta.description) + '">',
    '<meta data-seo="1" property="og:url" content="' + esc(url) + '">',
    '<meta data-seo="1" property="og:image" content="' + esc(image) + '">',
    '<meta data-seo="1" property="og:image:alt" content="' + esc(alt) + '">',
    '<meta data-seo="1" property="og:locale" content="en">',
    meta.publishedTime
      ? '<meta data-seo="1" property="article:published_time" content="' + esc(meta.publishedTime) + '">'
      : '',
    meta.modifiedTime
      ? '<meta data-seo="1" property="article:modified_time" content="' + esc(meta.modifiedTime) + '">'
      : '',
    meta.section ? '<meta data-seo="1" property="article:section" content="' + esc(meta.section) + '">' : '',
    '<meta data-seo="1" name="twitter:card" content="summary_large_image">',
    '<meta data-seo="1" name="twitter:title" content="' + esc(meta.title) + '">',
    '<meta data-seo="1" name="twitter:description" content="' + esc(meta.description) + '">',
    '<meta data-seo="1" name="twitter:image" content="' + esc(image) + '">',
  ].filter(Boolean);

  const nodes = meta.jsonLd || [];
  if (nodes.length) {
    const json = JSON.stringify(graph(nodes)).replace(/</g, '\\u003c');
    tags.push('<script data-seo="1" type="application/ld+json">' + json + '</script>');
  }
  return tags.join('\n    ');
}
