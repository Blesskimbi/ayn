import {
  Hero,
  Pillars,
  About,
  Mission,
  CoreValues,
  WhatWeDo,
  StrategicPillars,
  FocusAreas,
  Programmes,
  Ambassadors,
  Cohort,
  Testimonials,
  Events,
  Blog,
  GetInvolved,
  Contact,
} from '../components/Sections.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/** The original single-page site, now mounted at "/". */
export default function Home() {
  // Organization + WebSite + WebPage schema, and the canonical for the
  // domain root. See lib/seo.js.
  useSeo(pageMeta('/'));

  return (
    <>
      <Hero />
      <Pillars />
      <About />
      <Mission />
      <CoreValues />
      <WhatWeDo />
      <StrategicPillars />
      <FocusAreas />
      <Programmes />
      <Ambassadors />
      <Cohort />
      <Testimonials />
      <Events />
      <Blog />
      <GetInvolved />
      <WhatsAppCta />
      <Contact />
    </>
  );
}
