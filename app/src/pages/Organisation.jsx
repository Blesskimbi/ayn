import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, ArrowRight, Instagram, Facebook, Linkedin } from 'lucide-react';
import {
  About,
  Mission,
  CoreValues,
  WhatWeDo,
  StrategicPillars,
  Programmes,
  FocusAreas,
  Cohort,
  Contact,
} from '../components/Sections.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';
import { site } from '../data/content.js';

/**
 * The three organisational pages.
 *
 * They are assembled from the same section components the home page uses,
 * deliberately: AYN's story, mission, values and programmes are written once
 * in data/content.js, and a second hand-written copy would drift away from it
 * within a month. What each page adds is its own address, its own H1, its own
 * introduction, breadcrumbs and its own structured data — which is what lets
 * someone searching "African youth leadership programmes" land on the
 * programmes page rather than halfway down a long home page.
 */

function PageHead({ crumb, eyebrow, title, children }) {
  return (
    <section className="page-head">
      <div className="container">
        <Breadcrumbs items={[{ name: 'Home', path: '/' }, crumb]} />
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="h2">{title}</h1>
        {children}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ about */

export function AboutPage() {
  useSeo(pageMeta('/about'));

  return (
    <>
      <PageHead
        crumb={{ name: 'About', path: '/about' }}
        eyebrow="About Us"
        title="About African Youth Nexus"
      >
        <p>
          African Youth Nexus (AYN) is a youth-led Pan-African association working from Cameroon
          across the continent. We connect young Africans to knowledge, opportunities, leadership
          experience and practical skills — through reading cohorts, employability sessions,
          dialogue and mentorship.
        </p>
      </PageHead>

      <About />
      <Mission />
      <CoreValues />
      <WhatWeDo />
      <StrategicPillars />
      <WhatsAppCta />
    </>
  );
}

/* ------------------------------------------------------------- programmes */

export function ProgrammesPage() {
  useSeo(pageMeta('/programmes'));

  return (
    <>
      <PageHead
        crumb={{ name: 'Programmes', path: '/programmes' }}
        eyebrow="What We Run"
        title="AYN programmes"
      >
        <p>
          Reading cohorts, employability and digital skills sessions, leadership development and
          community dialogue — the work AYN actually runs, and the focus areas behind it. Members
          join a cohort; everything is free to take part in.
        </p>
      </PageHead>

      <Programmes />
      <FocusAreas />
      <Cohort />

      <section className="section">
        <div className="container center">
          <h2 className="h2">Take part</h2>
          <p>
            Membership is open to young Africans who want to read more and build practical skills.
            Applications are reviewed by the membership team.
          </p>
          <p>
            <Link className="btn btn--crimson" to="/join">
              Apply for membership <ArrowRight size={18} />
            </Link>
          </p>
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}

/* ---------------------------------------------------------------- contact */

const SOCIAL_ICONS = { Instagram, Facebook, Linkedin };

export function ContactPage() {
  useSeo(pageMeta('/contact'));

  const socials = (site.socials ?? []).filter((s) => s.url && SOCIAL_ICONS[s.icon]);

  return (
    <>
      <PageHead
        crumb={{ name: 'Contact', path: '/contact' }}
        eyebrow="Get in Touch"
        title="Contact African Youth Nexus"
      >
        <p>
          Whether you want to join AYN, volunteer your skills or explore a partnership, the team
          reads everything that arrives and replies by email.
        </p>
      </PageHead>

      <section className="section">
        <div className="container">
          <h2 className="h2 center">How to reach us</h2>
          <ul className="contact-cards">
            <li>
              <Mail size={22} />
              <h3>Email</h3>
              <a href={`mailto:${site.email}`}>{site.email}</a>
            </li>
            <li>
              <Phone size={22} />
              <h3>Phone</h3>
              <a href={`tel:${site.phone.replace(/\s+/g, '')}`}>{site.phone}</a>
            </li>
            <li>
              <MapPin size={22} />
              <h3>Where we are</h3>
              {/* No street address is published: AYN has not supplied one,
                  and inventing one would be worse than saying less. */}
              <p>
                Head office in {site.country}. AYN works across Africa and most of what we do
                happens online.
              </p>
            </li>
          </ul>

          {socials.length > 0 && (
            <div className="center" style={{ marginTop: '36px' }}>
              <h3>Follow AYN</h3>
              <div className="contact-socials">
                {socials.map(({ label, icon, url }) => {
                  const Icon = SOCIAL_ICONS[icon];
                  return (
                    <a key={label} href={url} target="_blank" rel="noreferrer noopener">
                      <Icon size={18} /> {label}
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <Contact />
      <WhatsAppCta />
    </>
  );
}
