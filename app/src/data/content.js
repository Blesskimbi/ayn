/**
 * African Youth Nexus (AYN): all site copy in one place.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  DEMO CONTENT                                                        │
 * │  Everything tagged `demo: true` is sample data used to populate the  │
 * │  layout for preview. It is NOT supplied by AYN and must be replaced  │
 * │  before the site goes live. Search this file for "demo: true".       │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * Verified facts from AYN (safe to keep):
 *   - First reading cohort: 3 months, 30 participants, 6 African countries.
 *   - Five leadership roles, held across different African countries.
 *   - Mission statement (see `mission`).
 *   - SDG 4 and SDG 8 focus areas and their sub-points.
 *   - AYN is NOT yet registered, copy says "working towards registration".
 */

import { ORG, FOUNDER } from '../lib/seo.js';

export const site = {
  name: ORG.name,
  shortName: ORG.alternateName,
  // AYN's official slogan. Written down once, in lib/seo.js, because the
  // Organization structured data emits it as `slogan` too.
  tagline: ORG.slogan,
  // Contact details and social accounts live in lib/seo.js, which is also
  // what the Organization structured data is built from. Keeping one copy
  // means the footer, the contact panel and the schema cannot disagree.
  email: ORG.email,
  phone: ORG.telephone,
  country: ORG.country,
  locations: [ORG.country],
  // demo: true, replace with AYN's real WhatsApp invite. Until the
  // REPLACE_ME marker is gone the button renders disabled rather than
  // sending people to a dead link.
  whatsappUrl: 'https://chat.whatsapp.com/JNYpLYzfNDjBXjylvTg8V6?s=cl&p=i&iam=2',

  // Social accounts. A blank `url` means AYN has not opened that account yet,
  // and the icon is simply not rendered, dead links pointing at "#" looked
  // broken and gave visitors nothing to click.
  socials: ORG.socials,
};

export const nav = [
  { label: 'Home', href: '/' },
  {
    label: 'About Us',
    href: '/about',
    children: [
      { label: 'Meet the Founder', href: '/founder' },
      { label: 'Mission & Vision', href: '/about#mission' },
      { label: 'Core Values', href: '/about#values' },
      { label: 'Strategic Pillars', href: '/about#strategic-pillars' },
      { label: 'Members', href: '/members' },
    ],
  },
  { label: 'Programmes', href: '/programmes' },
  { label: 'Board of Directors', href: '/#ambassadors' },
  {
    label: 'Get Involved',
    href: '/#join',
    children: [
      { label: 'Join the General Community', href: '/signup' },
      { label: 'Become a Registered Member', href: '/join' },
      { label: 'Volunteer with AYN', href: '/profile' },
      { label: 'Ambassadors', href: '/ambassadors' },
      { label: 'Volunteers', href: '/volunteers' },
    ],
  },
  { label: 'Blog', href: '/blog' },
  { label: 'Contact', href: '/contact' },
];

export const hero = {
  eyebrow: 'A Pan-African Youth Development Community',
  title:
    'CONNECTING YOUNG AFRICANS. EQUIPPING THEM WITH SKILLS. '
    + 'INSPIRING THEM TO CREATE IMPACT.',
  // Two paragraphs, split on the blank line by components/Sections.jsx.
  body:
    'African Youth Nexus (AYN) brings young Africans together to learn, develop practical '
    + 'skills, explore opportunities and take action on issues affecting their communities.\n\n'
    + 'Through education, employability development and social impact initiatives, we equip '
    + 'young people with the knowledge, competencies and connections they need to grow, access '
    + 'opportunities and contribute meaningfully to society.',
  primaryCta: { label: 'Join the Community', href: '#join' },
  secondaryCta: { label: 'Watch Our Story', href: '#cohort' },
  slides: [
    '/img/team/students-laptops.jpg',
    '/img/team/group-workshop.jpg',
    '/img/team/bench-session.jpg',
    '/img/team/lecture-hall.jpg',
    '/img/team/community-gathering.jpg',
    '/img/team/member-speaking.jpg',
  ],
};

/** Three-up panel overlapping the hero: same pattern as the reference. */
export const pillars = [
  {
    icon: 'BookOpen',
    title: 'Reading & Literacy',
    body: 'Cohort-based reading challenges that build a lasting reading culture among young Africans',
  },
  {
    icon: 'Briefcase',
    title: 'Skills & Employability',
    body: 'Practical training in the competencies that help members compete in the job market',
  },
  {
    icon: 'MessagesSquare',
    title: 'Dialogue & Community',
    body: 'Conversations, debates and peer exchange across borders, languages and disciplines',
  },
];

export const about = {
  eyebrow: 'About Us',
  title: 'About African Youth Nexus (AYN)',
  tagline: ORG.slogan,
  heading: 'Who We Are',
  // Kept short on purpose: this column sits beside the photo collage, and the
  // two are balanced against each other. Adding a paragraph here lengthens
  // the navy caption bar opposite it rather than breaking the layout, but it
  // is still the place to check if the section starts looking lopsided.
  body:
    'African Youth Nexus (AYN) is a youth-led Pan-African initiative connecting, equipping and '
    + 'empowering young Africans to become knowledgeable, skilled and socially responsible.\n\n'
    + 'We provide a platform to learn, exchange ideas, build practical skills and collaborate on '
    + 'initiatives that address real societal challenges, across three interconnected areas: '
    + 'educational and literacy development, employability development, and social impact.\n\n'
    + 'We are building a community where young Africans do not simply prepare for the future, '
    + 'but actively shape it.',
  /**
   * The community total, and the one number the home page leads with.
   *
   * Rendered as written, not counted up: the count-up animation started at
   * zero, so the prerendered HTML said "0+" to every crawler and link
   * preview. The first cohort's own figures are in `caption` below and in
   * `cohort`, and are a record of that cohort rather than this total.
   */
  stat: { value: 300, suffix: '+', label: 'Participants' },
  caption: {
    title: 'Our First Reading Cohort',
    body: '30 participants · 6 African countries · 3 months',
  },
  photoTall: '/img/team/classroom-session.jpg',
  photoTallAlt: 'Members seated at desks during an AYN session',
  photoWide: '/img/team/books-cohort.jpg',
  photoWideAlt: 'Books read by the first AYN reading cohort',
  cta: { label: 'Read More', href: '#mission' },
};

export const mission = {
  eyebrow: 'Mission & Vision',
  title: 'What We Are Working Towards',
  items: [
    {
      icon: 'Eye',
      heading: 'Our Vision',
      body:
        'To build a generation of educated, empowered, responsible, and purpose-driven young '
        + 'Africans who contribute meaningfully to the development of their communities and continent.',
    },
    {
      icon: 'Target',
      heading: 'Our Mission',
      body:
        'To connect young Africans to knowledge, opportunities, leadership, experience, and practical '
        + 'skills that enable them to grow personally, academically, and professionally while creating '
        + 'positive social impact.',
    },
  ],
  registrationNote: '',
};

/** The eight values AYN works by, numbered as AYN lists them. */
export const coreValues = {
  eyebrow: 'What Guides Us',
  title: 'Core Values',
  items: [
    { name: 'Integrity', body: 'Acting honestly, responsibly, and ethically.' },
    { name: 'Excellence', body: 'Pursuing quality and continuous improvement.' },
    { name: 'Inclusiveness', body: 'Promoting equal opportunities and participation.' },
    { name: 'Leadership', body: 'Encouraging responsibility, initiative, and service.' },
    { name: 'Collaboration', body: 'Building meaningful relationships and partnerships.' },
    { name: 'Accountability', body: 'Accepting responsibility for decisions and actions.' },
    { name: 'Learning', body: 'Promoting curiosity, knowledge sharing, and lifelong development.' },
    { name: 'Impact', body: 'Prioritizing meaningful and sustainable contribution to society.' },
  ],
};

/**
 * SUPERSEDED, and no longer rendered by any page.
 *
 * AYN's new "Who We Are" copy says its work focuses on *three* interconnected
 * areas, and `strategicPillars` above now names exactly those three with
 * AYN's own lead sentences and activity lists. Rendering this four-area
 * version alongside it put "four key areas" and "three interconnected areas"
 * on the same page. It is kept here, unrendered, so the wording is not lost
 * if AYN wants the fourth area (Leadership Development) back as its own
 * section: re-adding it means importing <WhatWeDo /> in Home.jsx and
 * Organisation.jsx again and restoring the nav entry.
 */
export const whatWeDo = {
  eyebrow: 'Our Work',
  title: 'What We Do',
  body: 'Our work is centred around four key areas:',
  items: [
    {
      title: 'Education, Literacy and Learning',
      body:
        'Promoting a culture of reading, continuous learning, intellectual development, and access '
        + 'to knowledge through reading initiatives, educational activities, and learning opportunities.',
    },
    {
      title: 'Leadership Development',
      body:
        'Equipping young people with leadership competencies, critical thinking, communication '
        + 'skills, and the confidence to take initiative and become active contributors to their '
        + 'communities.',
    },
    {
      title: 'Employability and Skills Development',
      body:
        'Bridging the gap between education and the world of work by providing practical skills '
        + 'development, career guidance, professional development, and opportunities that prepare '
        + 'young people for employment and entrepreneurship.',
    },
    {
      title: 'Social Impact and Community Engagement',
      body:
        'Encouraging youth participation in community development through awareness campaigns, '
        + 'volunteer initiatives, community engagement, and projects that respond to societal needs.',
    },
  ],
};

/**
 * AYN's three strategic pillars, lettered A, B and C as AYN lists them.
 *
 * Each carries the lead sentence AYN writes for the pillar plus the
 * activities under it, so this section is the whole statement of what AYN
 * does. It supersedes the older four-area "What We Do" section, which said
 * four areas where "Who We Are" now says three; see `whatWeDo` below.
 */
export const strategicPillars = {
  eyebrow: 'Strategic Pillars',
  title: 'Our Three Strategic Pillars',
  items: [
    {
      label: 'A',
      title: 'Educational and Literacy Development',
      body:
        'We promote a culture of reading, continuous learning, knowledge sharing and '
        + 'intellectual growth among young Africans.',
      points: [
        'Reading challenges and reading communities.',
        'Educational campaigns and school sensitization.',
        'Knowledge-sharing sessions and webinars.',
        'Book discussions and learning activities.',
        'Access to educational resources and learning opportunities.',
      ],
    },
    {
      label: 'B',
      title: 'Employability Development',
      body:
        'We equip young people with practical competencies and professional skills that improve '
        + 'their readiness for the job market, entrepreneurship and the changing world of work.',
      points: [
        'CV and cover letter development.',
        'Job interview preparation and simulations.',
        'Communication and public speaking.',
        'Personal branding and professional development.',
        'Digital and workplace skills development.',
        'Career guidance and employability training.',
        'Exposure to professional experiences and opportunities.',
      ],
    },
    {
      label: 'C',
      title: 'Social Impact and Community Development',
      body:
        'We encourage young people to become active contributors to their communities by '
        + 'identifying societal challenges and participating in initiatives that create '
        + 'meaningful change.',
      points: [
        'Community outreach and school visits.',
        'Public awareness and sensitization campaigns.',
        'Youth-led community projects.',
        'Volunteerism and civic engagement.',
        'Social responsibility initiatives.',
        'Collaborative projects addressing community needs.',
      ],
    },
  ],
};

/** Closing invitation that opens the "Get Involved" section. */
export const nexus = {
  eyebrow: 'Join Us',
  title: 'Be Part of the Nexus',
  body:
    'We believe that every young person has something valuable to contribute. Whether you are a '
    + 'student, young professional, aspiring leader, volunteer, or someone looking to grow and make '
    + 'a difference, there is a place for you within the Nexus.\n\n'
    + 'Together, we can connect ideas, develop potential, and create impact.',
  signoff:
    `African Youth Nexus: ${ORG.slogan}`,
};

/**
 * 2×2 crimson-circle grid, the reference site's "Our Focus Areas" pattern.
 * Content is AYN's two SDGs, split into their sub-themes.
 */
export const focusAreas = {
  eyebrow: 'Our Focus Areas',
  title: 'Aligned to the Global Goals',
  body:
    'Everything AYN does sits under two United Nations Sustainable Development Goals: SDG 4 ' +
    '(Quality Education) and SDG 8 (Decent Work and Economic Growth). They shape which programmes ' +
    'we run and how we measure whether they are working.',
  items: [
    {
      icon: 'BookOpen',
      tag: 'SDG 4',
      title: 'Literacy & Reading Culture',
      body: 'Youth literacy development, reading culture and learning initiatives',
    },
    {
      icon: 'GraduationCap',
      tag: 'SDG 4',
      title: 'Education & Exam Preparation',
      body: 'Educational awareness, study techniques and access to learning opportunities',
    },
    {
      icon: 'Briefcase',
      tag: 'SDG 8',
      title: 'Employability & Communication',
      body: 'CV and professional email writing, interview preparation and simulations',
    },
    {
      icon: 'TrendingUp',
      tag: 'SDG 8',
      title: 'Digital & Career Readiness',
      body: 'Digital marketing, digital skills and remote-work readiness',
    },
  ],
};

export const programmes = {
  eyebrow: 'Programmes',
  title: 'Explore Our Programmes',
  body:
    'Our programmes are delivered in cohorts so that members learn alongside peers from across ' +
    'the continent rather than on their own.',
  items: [
    {
      img: '/img/team/books-cohort.jpg',
      tag: 'SDG 4',
      title: 'Reading Cohorts',
      body:
        'A structured three-month reading challenge where members read together, discuss what they ' +
        'read and build a habit that outlasts the cohort.',
    },
    {
      img: '/img/team/computer-lab.jpg',
      tag: 'SDG 8',
      title: 'Employability Skills',
      body:
        'CV writing, professional email writing, interview preparation and interview simulations to ' +
        'get members ready for the job market.',
    },
    {
      img: '/img/team/lecture-hall.jpg',
      tag: 'SDG 4',
      title: 'Study & Exam Preparation',
      body:
        'Study techniques, examination preparation and educational awareness sessions for members ' +
        'still in formal education.',
    },
    {
      img: '/img/team/students-laptops.jpg',
      tag: 'SDG 8',
      title: 'Digital & Career Skills',
      body:
        'Digital marketing, digital skills and remote-work readiness for members building careers ' +
        'beyond their immediate location.',
    },
  ],
};

/**
 * Heading copy for the leadership section.
 *
 * The members themselves come from public.leadership through getLeadership();
 * the admin console publishes them. The five invented stand-ins that used
 * to sit here (fabricated names, countries and bios, with illustrated
 * portraits) were never rendered by any component and have been removed
 * along with their artwork.
 */
export const team = {
  eyebrow: 'Meet the team',
  title: 'Our Team',
};

/**
 * The Board of Directors: office holders only.
 *
 * AYN's country ambassadors used to sit in this list. They are a different
 * thing, one representative per country rather than a seat on the board, so
 * they now live in `countryAmbassadors` below and are shown with the
 * ambassadors and mentors on /volunteers. Both this list and the published
 * rows in public.leadership are split by isCountryAmbassador() in
 * lib/board-order.js, so a row published through the admin console lands in
 * the right section without anybody having to remember the rule.
 */
export const ambassadors = {
  eyebrow: 'Board of Directors',
  title: 'Meet Our Board of Directors',
  body:
    'Our Board of Directors leads AYN with vision, dedication and a deep commitment to ' +
    'connecting and empowering African youth across the continent.',
  /** Shown under the board, pointing at the country representatives. */
  ambassadorsNote: 'Our country ambassadors represent AYN nationally.',
  ambassadorsLink: { label: 'Meet our ambassadors', href: '/ambassadors' },
  members: [
    {
      initials: 'SG',
      img: '/img/ambassadors/ambassador-1.jpeg',
      name: 'Shey Courage Gooh',
      role: 'President & Founder',
      country: 'Cameroon',
      flag: '🇨🇲',
      bio: 'Leads AYN\'s overall direction, vision and growth across the continent.',
    },
    {
      initials: 'MG',
      img: '/img/ambassadors/ambassador-2.jpeg',
      name: 'Mercy Njeri Gichohi',
      role: 'Vice Secretary General',
      country: 'Kenya',
      flag: '🇰🇪',
      bio: 'Supports governance, coordination and administrative operations of AYN.',
    },
    {
      initials: 'AB',
      img: '/img/ambassadors/ambassador-3.jpeg',
      name: 'Adamu Bertilla',
      role: 'Human Resource Manager',
      country: 'Cameroon',
      flag: '🇨🇲',
      bio: 'Manages AYN\'s people, volunteer welfare and team development.',
    },
    {
      initials: 'ST',
      img: '/img/ambassadors/ambassador-4.jpeg',
      name: 'Showunmi Tomilola Blessing',
      role: 'Director of Communications',
      country: 'Nigeria',
      flag: '🇳🇬',
      bio: 'Leads AYN\'s messaging, channels and storytelling across all platforms.',
    },
    {
      initials: 'YA',
      img: '/img/ambassadors/ambassador-5.jpeg',
      name: 'Yusuf Abdulfatai',
      role: 'Director of Programmes',
      country: 'Nigeria',
      flag: '🇳🇬',
      bio: 'Oversees the design and delivery of AYN\'s cohorts and skills programmes.',
    },
    {
      initials: 'EO',
      img: '/img/ambassadors/ambassador-6.jpeg',
      name: 'Evans Otima',
      role: 'Vice President',
      country: 'Kenya',
      flag: '🇰🇪',
      bio: 'Partners with the President to drive AYN\'s strategy and member engagement.',
    },
    {
      initials: 'PN',
      img: '/img/ambassadors/ambassador-7.jpeg',
      name: 'Prudence Nemalili',
      role: 'Secretary General',
      country: 'South Africa',
      flag: '🇿🇦',
      bio: 'Maintains AYN\'s records, governance and official correspondence.',
    },
  ],
};

/**
 * The founder's profile page, /founder.
 *
 * Her card in the Board of Directors section links here, which is the only
 * board card that is a link: she is the one office holder with a page of her
 * own. Everything on that page is written here rather than in the component,
 * for the same reason as every other section, so the words can be changed
 * without touching JSX.
 *
 * `boardName` is what ties the two together. components/Sections.jsx links a
 * board card to /founder when the name on the card matches it, so the link
 * survives the row being republished through the admin console, where the id
 * changes but the name does not.
 */
export const founder = {
  path: '/founder',
  /** Matched against the name on a board card; see the note above. */
  boardName: FOUNDER.name,

  eyebrow: 'Meet the Founder',
  name: FOUNDER.name,
  role: `${FOUNDER.jobTitle}, African Youth Nexus`,
  country: FOUNDER.country,
  flag: '🇨🇲',

  /** The opening line, set larger than the body text. */
  standfirst:
    'Shey Courage Gooh is a Cameroonian pharmacy student, youth advocate and emerging leader '
    + 'passionate about education, leadership, employability and social impact.',

  portrait: {
    src: FOUNDER.image,
    alt: 'Shey Courage Gooh, President and Founder of African Youth Nexus',
  },

  /** The four facts worth reading before the prose. `icon` → lucide name. */
  facts: [
    {
      icon: 'GraduationCap',
      label: 'Studying',
      value: 'Level 4 Pharm D, University of Dschang',
    },
    { icon: 'MapPin', label: 'Based in', value: 'Cameroon' },
    { icon: 'Users', label: 'Founded', value: 'African Youth Nexus (AYN)' },
    { icon: 'Mic', label: 'Recognised as', value: 'Best Orator, West Region of Cameroon' },
  ],

  /**
   * The profile itself, in reading order. Each section is a heading and one
   * or more paragraphs, optionally with a photograph beside it.
   */
  sections: [
    {
      id: 'study',
      heading: 'Study, and what comes after it',
      body: [
        'She is currently a Level 4 Pharm D student at the Faculty of Medicine and '
        + 'Pharmaceutical Sciences, University of Dschang, Cameroon.',
        'Beyond her academic pursuits, Shey is committed to personal development, youth '
        + 'empowerment and creating opportunities that enable young people to discover their '
        + 'potential, develop relevant skills and become active contributors to their '
        + 'communities.',
      ],
      image: {
        src: '/img/founder/founder-casual.jpeg',
        alt: 'Shey Courage Gooh, founder of African Youth Nexus',
      },
    },
    {
      id: 'leadership',
      heading: 'Leadership, communication and advocacy',
      body: [
        'Her interest in leadership and communication has seen her take up various roles in '
        + 'youth-led initiatives and organisations, where she has contributed to programme '
        + 'development, communication, advocacy and community engagement.',
      ],
      /** Rendered as a short list of named recognitions under the paragraph. */
      honours: [
        { title: 'Best Orator', detail: 'West Region of Cameroon', year: '2026' },
        {
          title: 'Second Best Debater',
          detail: 'Faculty of Medicine and Pharmaceutical Sciences',
        },
      ],
    },
    {
      id: 'ayn',
      heading: 'Founding African Youth Nexus',
      body: [
        'Driven by the conviction that young Africans need more than academic qualifications to '
        + 'thrive, Shey founded African Youth Nexus (AYN), a youth initiative established to '
        + 'connect, equip and empower young Africans through educational and literacy '
        + 'development, employability development and social impact.',
        'Through AYN, she hopes to build a community where young people can access learning '
        + 'opportunities, develop practical competencies, exchange ideas, discover their purpose '
        + 'and translate their potential into meaningful contributions to society.',
      ],
      image: {
        src: '/img/founder/founder-fieldwork.jpeg',
        alt: 'Community fieldwork, part of African Youth Nexus’s social impact work',
      },
    },
  ],

  /** Set apart from the prose, because it is the thing she is quoted on. */
  philosophy: {
    heading: 'Her leadership philosophy',
    quote:
      'Young people should not simply wait for opportunities to come their way; they should be '
      + 'equipped to create opportunities, take responsibility and become part of the solutions '
      + 'their communities need.',
    body:
      'As the founder of African Youth Nexus, Shey continues to champion a generation of '
      + 'informed, skilled, purposeful and socially responsible young Africans.',
  },

  /** The closing line, on its own band. */
  vision: {
    label: 'Her vision is simple',
    text:
      'To see young Africans not only prepared for the future but actively shaping it.',
  },

  cta: {
    heading: 'Be part of what she is building',
    body:
      'AYN is open to young Africans who want to read more, build practical skills and belong '
      + 'to a community that takes them seriously.',
  },
};

/**
 * Country ambassadors: one official representative per country.
 *
 * Listed with the ambassadors and mentors on /volunteers rather than on the
 * Board of Directors, because representing AYN in a country is not a seat on
 * the board. They all carry the same official description, with the country
 * filled in.
 */
export const countryAmbassadors = {
  eyebrow: 'Country Ambassadors',
  title: 'AYN Across the Continent',
  body:
    'Our country ambassadors are AYN\'s official representatives on the ground. Each one leads '
    + 'AYN\'s activities in their country, from reading cohorts and school visits to community '
    + 'projects and partnerships.',
  members: [
    {
      initials: 'PM',
      img: '/img/ambassadors/ambassador-8.jpeg',
      name: 'Pauline Mbouen',
      role: 'Ambassador, Cameroon',
      country: 'Cameroon',
      flag: '🇨🇲',
      bio:
        'Serves as the official representative of African Youth Nexus in Cameroon, '
        + 'overseeing all AYN activities within the country.',
    },
    {
      initials: 'NM',
      img: '/img/ambassadors/ambassador-9.jpeg',
      name: 'Njeri Mercy',
      role: 'Ambassador, Kenya',
      country: 'Kenya',
      flag: '🇰🇪',
      bio:
        'Serves as the official representative of African Youth Nexus in Kenya, '
        + 'overseeing all AYN activities within the country.',
    },
    {
      initials: 'CN',
      img: '/img/ambassadors/ambassador-10.jpeg',
      name: 'Conqueror Nkemakolam Ogbonnaya',
      role: 'Ambassador, Nigeria',
      country: 'Nigeria',
      flag: '🇳🇬',
      bio:
        'Serves as the official representative of African Youth Nexus in Nigeria, '
        + 'overseeing all AYN activities within the country.',
    },
    {
      initials: 'HP',
      img: '/img/ambassadors/herman.jpeg',
      name: 'Helman Peter',
      role: 'Ambassador, Tanzania',
      country: 'Tanzania',
      flag: '🇹🇿',
      bio:
        'Serves as the official representative of African Youth Nexus in Tanzania, '
        + 'overseeing all AYN activities within the country.',
    },
  ],
};

export const cohort = {
  title: 'Our First Reading Cohort',
  body:
    'Over three months, 30 participants from six African countries read together, met for ' +
    'discussion and completed the challenge as a group. Video feedback recorded by participants ' +
    'will be published here.',
  poster: '/img/team/art-session.jpg',
  background: '/img/team/bench-session.jpg',
  stats: [
    { value: 30, label: 'Participants' },
    { value: 6, label: 'Countries' },
    { value: 3, label: 'Months' },
  ],
};

/** DEMO: written to exercise the reference's ribbon/stars/pill card. */
export const testimonials = {
  eyebrow: 'Testimonials',
  title: 'What Our Members Say',
  demo: true,
  items: [
    {
      quote: 'The cohort gave me a reading habit I had wanted for years but never managed on my own.',
      author: 'Cohort Member',
    },
    {
      quote:
        'The CV and interview sessions were the first practical career help I had ever received. I walked into my next interview prepared.',
      author: 'Cohort Member',
    },
    {
      quote:
        'Meeting young people from five other countries changed how I think about my own work and what is possible.',
      author: 'Cohort Member',
    },
  ],
};

/**
 * Three ways in, and they are not the same thing.
 *
 *   generalCommunity  free. An account, and the WhatsApp community.
 *   membership        paid. Official AYN membership, fee verified by the team.
 *   volunteer         for registered members only.
 *
 * The order below is the order they appear in "Get Involved", which is also
 * the order someone moves through them.
 */
export const generalCommunity = {
  eyebrow: 'Free',
  title: 'Join the General Community',
  body:
    'Create a free AYN account. No fee, no application to wait on. You get the WhatsApp ' +
    'community, where cohort announcements, reading discussions and session reminders happen.',
  points: [
    'Free to create, takes a minute',
    'The AYN WhatsApp community',
    'Hear about cohorts and sessions first',
    'Upgrade to official membership whenever you are ready',
  ],
  cta: { label: 'Create a free account', href: '/signup' },
  note: 'A free account is not official membership and carries no member benefits.',
};

export const membership = {
  eyebrow: 'Official membership',
  title: 'Become a Registered Member',
  body:
    'Official membership is for young Africans who want to belong properly: cohorts, member ' +
    'sessions and the member directory. It carries a one-off registration fee, which the ' +
    'membership team confirms before your account is marked as a registered member.',
  points: [
    'Join cohort-based reading challenges',
    'Access employability and digital skills sessions',
    'Appear in the public member directory',
    'Become eligible to volunteer with AYN',
  ],
  cta: { label: 'Register as a member', href: '/join' },
  note: 'Requires a free AYN account and a one-off registration fee.',
};

/**
 * The registration fee and how it is paid.
 *
 * There is no payment gateway in this stack. Someone pays through one of the
 * channels below, submits the transaction reference, and the membership team
 * confirms it against the account. Edit the amount, the currency and the
 * channels here; nothing else needs to change.
 *
 * `ready` is the switch for that: while it is false the payment step says the
 * details are being finalised rather than sending anybody money to a number
 * nobody owns. Set it false again if a channel below stops working.
 */
export const membershipFee = {
  ready: true,
  amount: 5000,
  currency: 'XAF',
  /** What a member sees next to the amount. */
  display: '5,000 FCFA',
  blurb:
    'A one-off registration fee. It covers the running costs of cohorts, facilitation and the ' +
    'materials AYN shares with its members.',

  /**
   * Paying in two halves, for members for whom the full amount at once is hard.
   *
   * This is not only copy: the member declares which instalment they are
   * paying and the membership team confirms each one. Membership is confirmed
   * only once the full fee has arrived, which the database enforces rather
   * than the browser; see submit_my_membership_payment() and
   * admin_verify_member_payment() in the membership-instalments migration.
   *
   * Set `allowed: false` to withdraw the option: the payment form then offers
   * the full amount only, and part-paid memberships already in flight still
   * finish correctly.
   */
  instalments: {
    allowed: true,
    count: 2,
    amount: 2500,
    display: '2,500 FCFA',
    note:
      'If paying the full amount at once is difficult, you can pay in two instalments of '
      + '2,500 FCFA. Your membership is confirmed once the full 5,000 FCFA has been received.',
  },
  // Only channels AYN can actually receive money on belong here. Orange Money
  // and a bank account were listed as placeholders and have been removed
  // rather than shipped as REPLACE_ME: a payment channel nobody owns is worse
  // than one that is absent. Add them back when AYN has them.
  channels: [
    {
      id: 'momo',
      label: 'MTN Mobile Money',
      detail: '+237 678 20 81 00',
    },
    {
      id: 'other',
      label: 'Another way',
      detail:
        'If you arranged a different way to pay with the team, say which in the reference field.',
    },
  ],
};

export const volunteer = {
  eyebrow: 'Members only',
  title: 'Volunteer with AYN',
  body:
    'AYN is built by its volunteers. If you can facilitate sessions, mentor members, design, write '
    + 'or help run the community, we would like to hear from you. Volunteering is a designation '
    + 'added to your member profile, open to registered members whose fee has been confirmed.',
  points: [
    'Facilitate reading or skills sessions',
    'Mentor members one-to-one',
    'Contribute design, writing or communications',
    'Help coordinate cohorts and events',
  ],
  cta: { label: 'Go to your dashboard', href: '/profile' },
  note: 'Register and pay as a member first, then express interest from your dashboard.',
};

/** DEMO: uses the reference's blog-card pattern. */
export const events = {
  eyebrow: 'Events',
  title: 'Upcoming & Announcements',
  demo: true,
  items: [
    {
      img: '/img/team/books-cohort.jpg',
      date: 'Applications open',
      title: 'Second Reading Cohort: Call for Participants',
    },
    {
      img: '/img/team/group-workshop.jpg',
      date: 'Monthly',
      title: 'Employability Clinic: CVs, Cover Letters and Interviews',
    },
    {
      img: '/img/team/member-speaking.jpg',
      date: 'Quarterly',
      title: 'AYN Debate Night: Youth Employment Across Africa',
    },
  ],
};

/** DEMO: uses the reference's blog-card pattern. */
export const blog = {
  eyebrow: 'Recent Articles',
  title: 'Stories & Updates',
  demo: true,
  posts: [
    {
      img: '/img/team/students-laptops.jpg',
      date: 'Reading',
      title: 'What Thirty Young Africans Learned Reading Together for Three Months',
    },
    {
      img: '/img/team/community-gathering.jpg',
      date: 'Employability',
      title: 'Writing a CV That Gets Read: Lessons From Our Skills Sessions',
    },
    {
      img: '/img/team/art-session.jpg',
      date: 'Community',
      title: 'Why Reading Culture Matters for Youth Employability',
    },
  ],
};

export const contact = {
  eyebrow: 'Get in Touch',
  title: 'Join Hands With Us',
  panelEyebrow: 'Contact',
  panelTitle: 'Talk to our team',
  panelBody:
    'Whether you want to join AYN, volunteer your skills, or explore a partnership, send us a ' +
    'message and the team will come back to you.',
  subjects: ['Membership enquiry', 'Volunteering', 'Partnership or sponsorship', 'General enquiry'],
};

export const footer = {
  blurb:
    'African Youth Nexus is a youth-focused African community built around reading, learning, ' +
    'conversation and skills development.',
  explore: [
    { label: 'Home', href: '/' },
    { label: 'About Us', href: '/about' },
    { label: 'Meet the Founder', href: '/founder' },
    { label: 'Mission & Vision', href: '/about#mission' },
    { label: 'Core Values', href: '/about#values' },
    { label: 'Strategic Pillars', href: '/about#strategic-pillars' },
    { label: 'Members', href: '/members' },
    { label: 'Contact', href: '/contact' },
  ],
  involve: [
    { label: 'Programmes', href: '/programmes' },
    { label: 'Board of Directors', href: '/#ambassadors' },
    { label: 'Join the General Community', href: '/signup' },
    { label: 'Become a Registered Member', href: '/join' },
    { label: 'Volunteer with AYN', href: '/profile' },
    { label: 'Ambassadors', href: '/ambassadors' },
    { label: 'Volunteers', href: '/volunteers' },
    { label: 'Blog', href: '/blog' },
  ],
};
