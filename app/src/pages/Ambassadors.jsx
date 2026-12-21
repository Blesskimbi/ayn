import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CountryAmbassadors } from '../components/Sections.jsx';
import { DesignatedAmbassadors } from '../components/Designated.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * AYN's ambassadors: its official representatives.
 *
 * Ambassador is a designation on a member, not a kind of account, and it
 * reaches this page from the two places AYN grants it:
 *
 *   1. members given the designation in the admin console, which is the
 *      account-based path, rendered by <DesignatedAmbassadors />;
 *   2. the curated entries added by hand for representatives who have no
 *      account, rendered by <CountryAmbassadors />.
 *
 * Both are shown, curated first, because those are the country
 * representatives AYN publishes as its official roster.
 *
 * Volunteering is the other designation and has its own page, /volunteers. A
 * member can hold both. See
 * docs/superpowers/specs/2026-12-21-member-designations-design.md.
 */
export default function AmbassadorsPage() {
  useSeo(pageMeta('/ambassadors'));

  return (
    <>
      <section className="page-head">
        <div className="container">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Ambassadors', path: '/ambassadors' },
            ]}
          />
          <p className="eyebrow">Our Representatives</p>
          <h1 className="h2">AYN Ambassadors</h1>
          <p>
            Every country AYN works in has an official representative. They lead AYN&rsquo;s
            activities on the ground, from reading cohorts and school visits to community projects
            and local partnerships. Ambassadors are members who have been given the designation by
            AYN, so they keep their member profile and may volunteer as well.
          </p>
        </div>
      </section>

      <CountryAmbassadors />

      <DesignatedAmbassadors />

      <section className="section section--tint">
        <div className="container center">
          <p className="eyebrow">Get Involved</p>
          <h2 className="h2">Want to represent AYN in your country?</h2>
          <p>
            Ambassadors are drawn from our members, and the designation is given by AYN. Register
            as a member first, then talk to the team.
          </p>
          <div className="profile-actions" style={{ justifyContent: 'center' }}>
            <Link className="btn btn--crimson" to="/join">
              Become a registered member <ArrowRight size={16} />
            </Link>
            <Link className="btn btn--outline-navy" to="/members">
              Browse all members
            </Link>
          </div>
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}
