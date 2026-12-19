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

import { ORG } from '../lib/seo.js';

export const site = {
  name: ORG.name,
  shortName: ORG.alternateName,
  tagline: 'Read. Learn. Grow. Together.',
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
      { label: 'Mission & Vision', href: '/about#mission' },
      { label: 'Core Values', href: '/about#values' },
      { label: 'What We Do', href: '/about#what-we-do' },
      { label: 'Strategic Pillars', href: '/about#strategic-pillars' },
      { label: 'Ambassadors & Mentors', href: '/volunteers' },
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
      { label: 'Volunteer as an Ambassador', href: '/profile' },
      { label: 'Ambassadors & Mentors', href: '/volunteers' },
    ],
  },
  { label: 'Blog', href: '/blog' },
  { label: 'Contact', href: '/contact' },
];

export const hero = {
  eyebrow: 'A Pan-African Youth Community',
  title: 'BUILDING A GENERATION THAT READS, LEARNS AND LEADS',
  body:
    'African Youth Nexus (AYN) brings young Africans together through reading, learning, ' +
    'meaningful conversation and skills development, so that every member grows the knowledge ' +
    'and competencies to contribute to their community and compete in the job market.',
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
  tagline: 'Connecting Young Africans. Empowering Leaders. Creating Impact.',
  heading: 'Who We Are',
  body:
    'African Youth Nexus (AYN) is a youth-led association committed to connecting, equipping, and '
    + 'empowering young Africans to become purposeful, skilled, and socially responsible individuals '
    + 'who contribute meaningfully to their communities and society.\n\n'
    + 'We believe that Africa\'s future depends not only on the opportunities available to its young '
    + 'people but also on their capacity to recognise opportunities, develop their potential, and '
    + 'take action.\n\n'
    + 'AYN provides a platform where young people can learn, exchange ideas, develop practical '
    + 'skills, build meaningful connections, and collaborate on initiatives that address real '
    + 'societal challenges.',
  approach: {
    heading: 'Our Approach',
    body:
      'At AYN, we believe that empowerment goes beyond inspiration. It requires access to knowledge, '
      + 'practical learning, meaningful relationships, and opportunities to take action.\n\n'
      + 'We therefore create spaces where young people do not simply participate but also contribute, '
      + 'collaborate, lead, and translate what they learn into meaningful action.\n\n'
      + 'Through our programmes, partnerships, and community initiatives, we seek to make youth '
      + 'development practical, inclusive, and impactful.',
  },
  stat: { value: 30, suffix: '', label: 'Participants' },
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

/** The four areas AYN's work is centred around. */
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

/** AYN's two strategic pillars, lettered A and B as AYN lists them. */
export const strategicPillars = {
  eyebrow: 'Strategic Pillars',
  title: 'AYN\'s Strategic Pillars',
  items: [
    {
      label: 'A',
      title: 'Educational and Literacy Development',
      points: [
        'Promoting reading culture and literacy.',
        'Establishing reading clubs and learning communities.',
        'Organising reading sessions, book discussions, and debates.',
        'Encouraging critical thinking and intellectual development.',
        'Creating opportunities for knowledge exchange and mentorship.',
      ],
    },
    {
      label: 'B',
      title: 'Youth Leadership and Employability Development',
      points: [
        'Developing leadership and communication skills.',
        'Promoting professional readiness and employability.',
        'Supporting CV writing and interview preparation.',
        'Providing digital and practical skills development opportunities.',
        'Encouraging networking, mentorship, and responsible citizenship.',
        'Supporting youth participation in community development.',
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
    'African Youth Nexus: Connecting Young Africans. Empowering Leaders. Creating Impact.',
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

export const ambassadors = {
  eyebrow: 'Board of Directors',
  title: 'Meet Our Board of Directors',
  body:
    'Our Board of Directors leads AYN with vision, dedication and a deep commitment to ' +
    'connecting and empowering African youth across the continent.',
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
      initials: 'NK',
      img: '/img/ambassadors/ambassador-2.jpeg',
      name: 'Ngina Kasiva Faith',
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
    {
      initials: 'PM',
      img: '/img/ambassadors/ambassador-8.jpeg',
      name: 'Pauline Mbouen',
      role: 'Ambassador, Cameroon',
      country: 'Cameroon',
      flag: '🇨🇲',
      bio: 'Represents AYN in Cameroon, championing youth literacy and community growth.',
    },
    {
      initials: 'NM',
      img: '/img/ambassadors/ambassador-9.jpeg',
      name: 'Njeri Mercy',
      role: 'Ambassador, Kenya',
      country: 'Kenya',
      flag: '🇰🇪',
      bio: 'Connecting young Kenyans through reading culture and community engagement.',
    },
    {
      initials: 'CN',
      img: '/img/ambassadors/ambassador-10.jpeg',
      name: 'Conqueror Nkemakolam Ogbonnaya',
      role: 'Ambassador, Nigeria',
      country: 'Nigeria',
      flag: '🇳🇬',
      bio: 'Championing youth empowerment and literacy across Nigeria.',
    },
    {
      initials: 'HP',
      img: '/img/ambassadors/herman.jpeg',
      name: 'Helman Peter',
      role: 'Ambassador, Tanzania',
      country: 'Tanzania',
      flag: '🇹🇿',
      bio: 'Representing AYN in Tanzania, connecting young people through reading and learning.',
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
    'Appear in the public member directory (optional)',
    'Become eligible to volunteer as an ambassador',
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
  amount: 10000,
  currency: 'XAF',
  /** What a member sees next to the amount. */
  display: '10,000 FCFA',
  blurb:
    'A one-off registration fee. It covers the running costs of cohorts, facilitation and the ' +
    'materials AYN shares with its members.',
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
  title: 'Volunteer as an Ambassador',
  body:
    'AYN is built by ambassadors. If you can facilitate sessions, mentor members, design, write or ' +
    'help run the community, we would like to hear from you. Volunteering is open to registered ' +
    'members whose registration fee has been confirmed.',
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
    { label: 'Mission & Vision', href: '/about#mission' },
    { label: 'Core Values', href: '/about#values' },
    { label: 'Strategic Pillars', href: '/about#strategic-pillars' },
    { label: 'Contact', href: '/contact' },
  ],
  involve: [
    { label: 'Programmes', href: '/programmes' },
    { label: 'Board of Directors', href: '/#ambassadors' },
    { label: 'Join the General Community', href: '/signup' },
    { label: 'Become a Registered Member', href: '/join' },
    { label: 'Volunteer as an Ambassador', href: '/profile' },
    { label: 'Blog', href: '/blog' },
  ],
};
