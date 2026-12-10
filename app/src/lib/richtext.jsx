/**
 * Renderer for post bodies.
 *
 * public.posts.body is a plain-text column edited in a textarea in the admin
 * console, so an article arrives as text, not HTML. It is turned into real
 * elements here rather than injected with dangerouslySetInnerHTML: the body
 * is written by whoever holds a content-manager role, and React escaping is
 * free insurance that a pasted <script> stays inert.
 *
 * The small amount of Markdown understood is the amount that matters for
 * search and for answer engines — headings so the article has structure and
 * a table of contents, lists so steps and requirements are extractable, and
 * links so sources can be cited:
 *
 *   ## Heading            h2, with an id for the table of contents
 *   ### Heading           h3, likewise
 *   - item   /  * item    bullet list
 *   1. item               numbered list
 *   > quote               blockquote
 *   **bold**              strong
 *   [text](https://…)     link (external links get rel="noreferrer")
 *   blank line            new paragraph
 */

export function slugifyHeading(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
}

/** Minutes to read, at the 200 words-per-minute convention. */
export function readingMinutes(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/** Blocks, in document order. Pure, so the prerenderer can use it too. */
export function parseBlocks(text) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ type: 'p', text: paragraph.join(' ') });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const content = heading[2].trim();
      blocks.push({
        type: heading[1].length === 2 ? 'h2' : 'h3',
        text: content,
        id: slugifyHeading(content),
      });
      continue;
    }

    const bullet = line.match(/^[-*]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (!list || list.type !== 'ul') {
        flushList();
        list = { type: 'ul', items: [] };
      }
      list.items.push(bullet[1]);
      continue;
    }

    const numbered = line.match(/^\d+[.)]\s+(.*)$/);
    if (numbered) {
      flushParagraph();
      if (!list || list.type !== 'ol') {
        flushList();
        list = { type: 'ol', items: [] };
      }
      list.items.push(numbered[1]);
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'quote', text: quote[1] });
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

/** The h2/h3 blocks, for a table of contents. */
export function headings(text) {
  return parseBlocks(text)
    .filter((b) => b.type === 'h2' || b.type === 'h3')
    .map((b) => ({ id: b.id, text: b.text, level: b.type === 'h2' ? 2 : 3 }));
}

/* ------------------------------------------------------------ inline spans */

const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
const BOLD = /\*\*([^*]+)\*\*/g;

/** Split one line into text, <strong> and <a> nodes. */
function inline(text, keyPrefix) {
  const nodes = [];
  let rest = String(text);
  let cursor = 0;
  let key = 0;

  // Links first: a link label may contain bold, but not the reverse.
  LINK.lastIndex = 0;
  let match;
  while ((match = LINK.exec(rest)) !== null) {
    if (match.index > cursor) nodes.push(...bold(rest.slice(cursor, match.index), `${keyPrefix}-t${key++}`));
    const [, label, href] = match;
    nodes.push(
      <a key={`${keyPrefix}-a${key++}`} href={href} target="_blank" rel="noreferrer noopener">
        {label}
      </a>
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < rest.length) nodes.push(...bold(rest.slice(cursor), `${keyPrefix}-t${key++}`));
  return nodes;
}

function bold(text, keyPrefix) {
  const nodes = [];
  let cursor = 0;
  let key = 0;
  BOLD.lastIndex = 0;
  let match;
  while ((match = BOLD.exec(text)) !== null) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    nodes.push(<strong key={`${keyPrefix}-b${key++}`}>{match[1]}</strong>);
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

/* ---------------------------------------------------------------- renderer */

export function RichText({ text }) {
  const blocks = parseBlocks(text);
  if (!blocks.length) return null;

  return (
    <>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'h2':
            return (
              <h2 key={i} id={block.id} className="article__h2">
                {block.text}
              </h2>
            );
          case 'h3':
            return (
              <h3 key={i} id={block.id} className="article__h3">
                {block.text}
              </h3>
            );
          case 'ul':
            return (
              <ul key={i} className="article__list">
                {block.items.map((item, j) => (
                  <li key={j}>{inline(item, `${i}-${j}`)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i} className="article__list">
                {block.items.map((item, j) => (
                  <li key={j}>{inline(item, `${i}-${j}`)}</li>
                ))}
              </ol>
            );
          case 'quote':
            return (
              <blockquote key={i} className="article__quote">
                {inline(block.text, String(i))}
              </blockquote>
            );
          default:
            return <p key={i}>{inline(block.text, String(i))}</p>;
        }
      })}
    </>
  );
}
