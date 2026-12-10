import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock,
  Loader2,
  Newspaper,
  Tag,
  Building2,
  List,
} from 'lucide-react';
import {
  getPostsPage,
  getPostCategories,
  getPostBySlug,
  getRelatedPosts,
  publicMediaUrl,
} from '../lib/api.js';
import { useSeo } from '../lib/useSeo.js';
import { pageMeta, articleMeta, notFoundMeta, isStub, SITE_NAME } from '../lib/seo.js';
import { getPreload } from '../lib/preload.js';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { Img } from '../components/Img.jsx';
import { RichText, headings, readingMinutes } from '../lib/richtext.jsx';
import { WhatsAppCta } from '../components/WhatsApp.jsx';

const PER_PAGE = 9;

/**
 * Dates are formatted with an explicit locale and time zone on purpose.
 * `toLocaleDateString(undefined, …)` resolves differently in Node at build
 * time than in the reader's browser, and the two have to agree or hydration
 * replaces the date it just rendered.
 */
const DATE = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const prettyDate = (value) => (value ? DATE.format(new Date(value)) : '');

/* --------------------------------------------------------------- index -- */

function PostCard({ post }) {
  const img = publicMediaUrl(post.image_path);
  return (
    <article className="post post--linked">
      <Link to={`/blog/${post.slug}`} className="post__link">
        {img ? (
          <Img
            className="post__img"
            src={img}
            alt=""
            sizes="(max-width: 760px) 90vw, (max-width: 1024px) 45vw, 360px"
          />
        ) : (
          <div className="post__img post__img--blank" aria-hidden="true" />
        )}
        <div className="post__meta">
          <span className="post__rule" />
          <span className="post__dot" />
          <span className="post__date">
            {[prettyDate(post.published_at), post.category].filter(Boolean).join(' · ')}
          </span>
        </div>
        <h3>{post.title}</h3>
        {post.excerpt && <p className="post__excerpt">{post.excerpt}</p>}
        <span className="vol-card__link">
          Read article <ArrowRight size={15} />
        </span>
      </Link>
    </article>
  );
}

export function BlogIndex() {
  useSeo(pageMeta('/blog'));

  const preloaded = getPreload('/blog');
  const [rows, setRows] = useState(preloaded?.posts ?? []);
  const [count, setCount] = useState(preloaded?.count ?? 0);
  const [categories, setCategories] = useState(preloaded?.categories ?? []);
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(0);
  const [state, setState] = useState(preloaded ? 'ready' : 'loading');
  const [error, setError] = useState('');

  useEffect(() => {
    getPostCategories().then(({ data }) => {
      if (data?.length) setCategories(data);
    });
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, count: total, error: err } = await getPostsPage({ page, perPage: PER_PAGE, category });
      if (!active) return;
      if (err) {
        setError(err);
        setState('error');
        return;
      }
      setRows(data ?? []);
      setCount(total ?? 0);
      setState((data ?? []).length === 0 ? 'empty' : 'ready');
    })();
    return () => {
      active = false;
    };
  }, [page, category]);

  const pages = Math.max(1, Math.ceil(count / PER_PAGE));

  return (
    <>
      <section className="page-head">
        <div className="container">
          <Breadcrumbs items={[{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }]} />
          <p className="eyebrow">AYN Blog</p>
          <h1 className="h2">Youth development across Africa</h1>
          <p>
            Writing from African Youth Nexus on education and literacy, youth leadership,
            employability, digital skills, entrepreneurship and community development — drawn from
            what we see in our own reading cohorts and skills sessions.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {categories.length > 0 && (
            <div className="vol-filters" role="group" aria-label="Filter articles by category">
              <button
                type="button"
                className={`vol-chip${category === '' ? ' is-on' : ''}`}
                aria-pressed={category === ''}
                onClick={() => {
                  setPage(0);
                  setCategory('');
                }}
              >
                All articles
              </button>
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`vol-chip${category === c ? ' is-on' : ''}`}
                  aria-pressed={category === c}
                  onClick={() => {
                    setPage(0);
                    setCategory(c);
                  }}
                >
                  <Tag size={14} /> {c}
                </button>
              ))}
            </div>
          )}

          {state === 'loading' && (
            <div className="vol-loading" role="status" aria-live="polite">
              <Loader2 size={26} className="spin" />
              <span className="sr-only">Loading articles…</span>
            </div>
          )}

          {state === 'error' && <p className="auth-card__error">That didn’t load. {error}</p>}

          {state === 'empty' && (
            <div className="placeholder">
              <Newspaper size={30} strokeWidth={1.5} />
              <p>
                {category
                  ? `No articles in ${category} yet.`
                  : 'No articles have been published yet. Our first cornerstone pieces are being written.'}
              </p>
            </div>
          )}

          {state === 'ready' && (
            <>
              {/* Card titles are h3; without this the outline jumps h1 -> h3. */}
              <h2 className="sr-only">
                {category ? `Articles in ${category}` : 'Published articles'}
              </h2>
              <div className="posts__grid">
                {rows.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            </>
          )}

          {pages > 1 && (
            <div className="carousel__nav">
              <button
                className="carousel__btn"
                aria-label="Previous page of articles"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ArrowLeft size={20} />
              </button>
              <span className="vol-page">
                {page + 1} / {pages}
              </span>
              <button
                className="carousel__btn"
                aria-label="Next page of articles"
                disabled={page + 1 >= pages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ArrowRight size={20} />
              </button>
            </div>
          )}
        </div>
      </section>

      <WhatsAppCta />
    </>
  );
}

/* ------------------------------------------------------------- article -- */

export function BlogArticle() {
  const { slug } = useParams();
  const route = `/blog/${slug}`;
  const preloaded = getPreload(route);

  const [post, setPost] = useState(preloaded?.post ?? null);
  const [related, setRelated] = useState(preloaded?.related ?? []);
  const [state, setState] = useState(preloaded?.post ? 'ready' : 'loading');

  // Metadata has to exist before the fetch resolves or a crawler that does
  // run JavaScript may snapshot the page mid-load.
  useSeo(post ? articleMeta(post) : notFoundMeta());

  useEffect(() => {
    let active = true;
    (async () => {
      const { data } = await getPostBySlug(slug);
      if (!active) return;
      if (!data) {
        setState('missing');
        setPost(null);
        return;
      }
      setPost(data);
      setState('ready');
      const { data: more } = await getRelatedPosts({ slug, category: data.category });
      if (active) setRelated(more ?? []);
    })();
    return () => {
      active = false;
    };
  }, [slug]);

  if (state === 'loading') {
    return (
      <section className="section">
        <div className="container vol-loading" role="status" aria-live="polite">
          <Loader2 size={26} className="spin" />
          <span className="sr-only">Loading article…</span>
        </div>
      </section>
    );
  }

  if (state === 'missing' || !post) {
    return (
      <section className="section">
        <div className="container">
          <div className="placeholder">
            <Newspaper size={30} strokeWidth={1.5} />
            <h1 className="h2">That article isn’t published</h1>
            <p>It may have been unpublished, or the link may be wrong.</p>
            <Link className="btn btn--navy" to="/blog">
              <ArrowLeft size={18} /> All articles
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const img = publicMediaUrl(post.image_path);
  const toc = headings(post.body);
  const minutes = readingMinutes(post.body);
  const updated =
    post.updated_at && post.published_at
    && new Date(post.updated_at) - new Date(post.published_at) > 86400000
      ? post.updated_at
      : null;

  return (
    <>
      <article className="section article">
        <div className="container article__wrap">
          <Breadcrumbs
            items={[
              { name: 'Home', path: '/' },
              { name: 'Blog', path: '/blog' },
              { name: post.title, path: route },
            ]}
          />

          <header className="article__head">
            {post.category && (
              <Link className="article__cat" to="/blog">
                <Tag size={14} /> {post.category}
              </Link>
            )}
            <h1 className="h2">{post.title}</h1>
            {post.excerpt && <p className="article__standfirst">{post.excerpt}</p>}

            <ul className="article__byline">
              {/* The organisation is the author. public.posts.author_id
                  points at auth.users, which the public cannot read, and no
                  byline is published — naming a person here would be made up. */}
              <li>
                <Building2 size={15} /> {SITE_NAME}
              </li>
              {post.published_at && (
                <li>
                  <CalendarDays size={15} />
                  <time dateTime={post.published_at}>{prettyDate(post.published_at)}</time>
                </li>
              )}
              {updated && (
                <li>
                  Updated <time dateTime={updated}>{prettyDate(updated)}</time>
                </li>
              )}
              {!isStub(post) && (
                <li>
                  <Clock size={15} /> {minutes} min read
                </li>
              )}
            </ul>
          </header>

          {img && (
            <figure className="article__hero">
              <Img
                src={img}
                alt={post.title}
                sizes="(max-width: 820px) 94vw, 760px"
                loading="eager"
                fetchPriority="high"
              />
            </figure>
          )}

          {isStub(post) ? (
            <div className="placeholder">
              <p>
                This article is still being written. The headline and summary are published, the
                full piece is not yet.
              </p>
              <Link className="btn btn--outline-navy" to="/blog">
                See the published articles
              </Link>
            </div>
          ) : (
            <>
              {toc.length >= 3 && (
                <nav className="article__toc" aria-label="On this page">
                  <h2 className="article__toc-title">
                    <List size={16} /> On this page
                  </h2>
                  <ol>
                    {toc.map((h) => (
                      <li key={h.id} className={h.level === 3 ? 'is-sub' : undefined}>
                        <a href={`#${h.id}`}>{h.text}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}

              <div className="article__body">
                <RichText text={post.body} />
              </div>
            </>
          )}

          <footer className="article__foot">
            <p>
              African Youth Nexus is a youth-led Pan-African community working on reading,
              learning, leadership and employability. <Link to="/join">Become a member</Link> or{' '}
              <Link to="/volunteers">meet the ambassadors</Link>.
            </p>
          </footer>
        </div>
      </article>

      {related.length > 0 && (
        <section className="section section--tint">
          <div className="container">
            <div className="center">
              <p className="eyebrow">Keep reading</p>
              <h2 className="h2">Related articles</h2>
            </div>
            <div className="posts__grid">
              {related.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      <WhatsAppCta />
    </>
  );
}
