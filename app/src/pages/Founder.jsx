import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeft,
  GraduationCap,
  MapPin,
  Users,
  Mic,
  Award,
  Quote,
} from 'lucide-react';
import { Img } from '../components/Img.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta } from '../lib/seo.js';
import { founder } from '../data/content.js';

/**
 * The founder's profile, /founder.
 *
 * Reached from her card in the Board of Directors section on the home page,
 * which is a link only for her; see AmbassadorCard in components/Sections.jsx.
 *
 * It is a static page rather than a post in public.posts, deliberately. A blog
 * post is dated, falls down the index as newer ones arrive, and would carry
 * the organisation as its author, which is what articleSchema() publishes. A
 * profile is none of those things: it is a permanent page at a permanent URL
 * with Person structured data, which is also what lets a search engine
 * connect her name to AYN. See founderSchema() in lib/seo.js.
 *
 * All the words and the photographs are in data/content.js, so the copy can
 * be changed without opening this file.
 */

/** Icon names used in content.js → real lucide components. */
const icons = { GraduationCap, MapPin, Users, Mic };

export default function FounderPage() {
  useSeo(pageMeta('/founder'));

  return (
    <>
      {/* ---------------------------------------------------------- hero -- */}
      <section className="founder-hero">
        <div className="container">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Meet the Founder', path: '/founder' },
            ]}
          />

          <div className="founder-hero__grid">
            <div className="founder-hero__text">
              <p className="eyebrow">{founder.eyebrow}</p>
              <h1 className="founder-hero__name">{founder.name}</h1>
              <p className="founder-hero__role">{founder.role}</p>
              <p className="founder-hero__country">
                <span aria-hidden="true">{founder.flag}</span> {founder.country}
              </p>
              <p className="founder-hero__standfirst">{founder.standfirst}</p>
            </div>

            <figure className="founder-hero__figure">
              <Img
                className="founder-hero__img"
                src={founder.portrait.src}
                alt={founder.portrait.alt}
                /* The page's largest image and its LCP element, so it is not
                   lazy and is asked for first. */
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 860px) 86vw, 420px"
              />
            </figure>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- facts -- */}
      <section className="founder-facts">
        <div className="container">
          <ul className="founder-facts__list">
            {founder.facts.map((fact) => {
              const Icon = icons[fact.icon] ?? Users;
              return (
                <li key={fact.label}>
                  <Icon size={20} aria-hidden="true" />
                  <div>
                    <span className="founder-facts__label">{fact.label}</span>
                    <span className="founder-facts__value">{fact.value}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------ the story -- */}
      <section className="section founder-story">
        <div className="container">
          {founder.sections.map((block, i) => (
            <article
              key={block.id}
              id={block.id}
              /* Alternating sides, so a page of three blocks does not read as
                 three identical rows. Blocks with no photograph fall back to
                 a single centred column in CSS. */
              className={`founder-block${block.image ? '' : ' founder-block--plain'}${
                i % 2 === 1 ? ' founder-block--flip' : ''
              }`}
            >
              <div className="founder-block__text">
                <h2 className="founder-block__h">{block.heading}</h2>
                {block.body.map((para) => (
                  <p key={para.slice(0, 40)}>{para}</p>
                ))}

                {block.honours?.length > 0 && (
                  <ul className="founder-honours">
                    {block.honours.map((h) => (
                      <li key={h.title}>
                        <Award size={18} aria-hidden="true" />
                        <div>
                          <strong>
                            {h.title}
                            {h.year && <span className="founder-honours__year">{h.year}</span>}
                          </strong>
                          <span>{h.detail}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {block.image && (
                <figure className="founder-block__figure">
                  <Img
                    className="founder-block__img"
                    src={block.image.src}
                    alt={block.image.alt}
                    sizes="(max-width: 860px) 92vw, 440px"
                  />
                </figure>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------- philosophy -- */}
      <section className="section founder-philosophy">
        <div className="container">
          <p className="eyebrow">{founder.philosophy.heading}</p>
          <blockquote className="founder-quote">
            <Quote size={34} aria-hidden="true" />
            <p>{founder.philosophy.quote}</p>
          </blockquote>
          <p className="founder-philosophy__body">{founder.philosophy.body}</p>
        </div>
      </section>

      {/* -------------------------------------------------------- vision -- */}
      <section className="founder-vision">
        <div className="container">
          <p className="eyebrow">{founder.vision.label}</p>
          <p className="founder-vision__text">{founder.vision.text}</p>
        </div>
      </section>

      {/* ----------------------------------------------------------- cta -- */}
      <section className="section">
        <div className="container center">
          <h2 className="h2">{founder.cta.heading}</h2>
          <p style={{ maxWidth: '60ch', margin: '0 auto 26px' }}>{founder.cta.body}</p>
          <div className="profile-actions" style={{ justifyContent: 'center' }}>
            <Link className="btn btn--crimson" to="/join">
              Become a registered member <ArrowRight size={16} />
            </Link>
            <Link className="btn btn--outline-navy" to="/#ambassadors">
              <ArrowLeft size={16} /> Meet the board
            </Link>
          </div>
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}
