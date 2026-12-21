import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CountryAmbassadors } from '../components/Sections.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';

/**
 * AYN's country ambassadors, on a page of their own.
 *
 * They were briefly shown on /volunteers, above the member-submitted
 * directory. That mixed two different things on one page: an ambassador is
 * appointed by AYN to represent it in a country, while a volunteer profile is
 * written by a member and published once an administrator approves it. They
 * now have a page each, and /volunteers is the directory again.
 *
 * The cards themselves come from <CountryAmbassadors />, which reads the same
 * published rows as the Board of Directors and splits them by role; see
 * isCountryAmbassador in lib/board-order.js.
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
            and local partnerships.
          </p>
        </div>
      </section>

      <CountryAmbassadors />

      <section className="section section--tint">
        <div className="container center">
          <p className="eyebrow">Get Involved</p>
          <h2 className="h2">Want to represent AYN in your country?</h2>
          <p>
            Ambassadors are drawn from our registered members. Join as a member, then express your
            interest from your dashboard.
          </p>
          <div className="profile-actions" style={{ justifyContent: 'center' }}>
            <Link className="btn btn--crimson" to="/join">
              Become a registered member <ArrowRight size={16} />
            </Link>
            <Link className="btn btn--outline-navy" to="/volunteers">
              See our ambassadors &amp; mentors
            </Link>
          </div>
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}
