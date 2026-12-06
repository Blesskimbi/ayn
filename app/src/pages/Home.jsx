import {
  Hero,
  Pillars,
  About,
  Mission,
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

/** The original single-page site, now mounted at "/". */
export default function Home() {
  return (
    <>
      <Hero />
      <Pillars />
      <About />
      <Mission />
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
