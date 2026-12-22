import serviceLinks from "../content/blog-service-links.json";

/**
 * Leads each blog article to the page that solves its subject.
 *
 * `blog-service-links.json` holds, per slug, the question shown in the call to
 * action and where the in-text link goes. Articles left out of the file keep
 * the default call to action and their text untouched.
 */

type LinkRule = {
  /**
   * wrap: turn words already in the text into a link.
   * retarget: the words are a link already, send it to the service page.
   * append: add a sentence.
   */
  mode: "wrap" | "retarget" | "append";
  text: string;
  anchor: string;
  section: string;
};

type Destination = {
  href: string;
  support: string;
  button: string;
  /** Box shown in the middle of the article. */
  box: { label: string; title: string; accent: string; items: string[] };
};
type Article = { destination: string; question: string; link?: LinkRule };

const destinations = serviceLinks.destinations as Record<string, Destination>;
const articles = serviceLinks.articles as Record<string, Article>;

const DEFAULT_CTA = {
  question: "Precisa de um DPO?",
  support: "Garanta a conformidade da sua empresa hoje mesmo.",
  button: "Falar com especialista",
  href: "/contato",
};

const LAST_PARAGRAPH = "Último parágrafo";
/** Lines that sign the article: the link goes before them. */
const SIGNATURE = /^(Conteúdo da TOGETHER|Autora?:)/;
const BLOCK = /<(p|li)\b[^>]*>[\s\S]*?<\/\1>/gi;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">",
};

function plainText(html: string) {
  return html
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&(amp|quot|apos|nbsp|lt|gt);/g, (_, name: string) => NAMED_ENTITIES[name])
    .replace(/\s+/g, " ")
    .trim();
}

function linkTo(href: string, anchor: string) {
  return `<a href="${href}" data-blog-service-link>${anchor}</a>`;
}

/** Links the first occurrence of the anchor that is not already inside a link. */
function wrapAnchor(block: string, anchor: string, href: string) {
  let done = false;
  return block
    .split(/(<a\b[\s\S]*?<\/a>|<[^>]+>)/i)
    .map((part) => {
      if (done || part.startsWith("<") || !part.includes(anchor)) return part;
      done = true;
      return part.replace(anchor, () => linkTo(href, anchor));
    })
    .join("");
}

/** Sends the existing link with these words to another page. */
function retargetAnchor(block: string, anchor: string, href: string) {
  let done = false;
  return block.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (link, inner: string) => {
    if (done || plainText(inner) !== anchor) return link;
    done = true;
    return linkTo(href, inner);
  });
}

function isBody(block: RegExpMatchArray) {
  const text = plainText(block[0]);
  return text !== "" && !SIGNATURE.test(text);
}

function sectionEnd(html: string, section: string) {
  if (section === LAST_PARAGRAPH) {
    const last = [...html.matchAll(BLOCK)].filter(isBody).at(-1);
    return last ? last.index + last[0].length : -1;
  }

  const headings = [...html.matchAll(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi)];
  const current = headings.findLastIndex((heading) => plainText(heading[0]) === section);
  if (current < 0) return -1;

  const start = headings[current].index + headings[current][0].length;
  const end = headings[current + 1]?.index ?? html.length;
  const blocks = [...html.slice(start, end).matchAll(BLOCK)].filter(isBody);
  const last = blocks.filter((block) => block[1].toLowerCase() === "p").at(-1);
  return last ? start + last.index + last[0].length : -1;
}

export function getServiceCta(slug: string) {
  const article = articles[slug];
  if (!article) return DEFAULT_CTA;
  const { support, button, href } = destinations[article.destination];
  return { question: article.question, support, button, href };
}

/**
 * Applies the link rule of an article. If the text changed in WordPress and the
 * rule no longer fits, the content is returned as it came.
 */
export function applyServiceLink(html: string, slug: string) {
  const article = articles[slug];
  const rule = article?.link;
  if (!rule) return html;

  const { href } = destinations[article.destination];

  if (rule.mode !== "append") {
    const apply = rule.mode === "wrap" ? wrapAnchor : retargetAnchor;
    const block = [...html.matchAll(BLOCK)].find((item) => plainText(item[0]).includes(rule.text));
    if (!block) return html;
    return html.slice(0, block.index) + apply(block[0], rule.anchor, href) + html.slice(block.index + block[0].length);
  }

  const position = sectionEnd(html, rule.section);
  if (position < 0) return html;
  const sentence = rule.text.replace(rule.anchor, () => linkTo(href, rule.anchor));
  return `${html.slice(0, position)}\n<p>${sentence}</p>${html.slice(position)}`;
}

const ARROW =
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/** Closing sections and lists of links: the box never opens one of them. */
const CLOSING_SECTION = /^(perguntas frequentes|faq|fontes|refer[êe]ncias|conclus[ãa]o|pr[óo]ximos passos|checklist)|TOGETHER/i;

/**
 * Finds the section break closest to the middle of the text. Falls back to an
 * h3 when no h2 is near the middle. Short articles have no break and get none.
 */
function middleBreak(html: string) {
  const total = plainText(html).length;
  const breaks = [...html.matchAll(/<(h2|h3)\b[^>]*>[\s\S]*?<\/\1>/gi)]
    .map((heading) => ({
      index: heading.index,
      level: heading[1].toLowerCase(),
      text: plainText(heading[0]),
      distance: Math.abs(plainText(html.slice(0, heading.index)).length / total - 0.45),
    }))
    .filter((heading) => heading.text && !CLOSING_SECTION.test(heading.text));

  for (const level of ["h2", "h3"]) {
    const [closest] = breaks
      .filter((heading) => heading.level === level && heading.distance <= 0.15)
      .sort((a, b) => a.distance - b.distance);
    if (closest) return closest.index;
  }
  return -1;
}

/** Adds the TOGETHER box to the middle of the article, between two sections. */
export function insertServiceBox(html: string, slug: string) {
  const article = articles[slug];
  if (!article) return html;

  const position = middleBreak(html);
  if (position < 0) return html;

  const { href, button, box } = destinations[article.destination];
  const items = box.items.map((item) => `<li>${item}</li>`).join("");
  const aside =
    `<aside class="blog-service-box not-prose" aria-label="Serviço da TOGETHER">` +
    `<p class="blog-service-box-label">${box.label}</p>` +
    `<p class="blog-service-box-title">${box.title} <em>${box.accent}</em></p>` +
    `<ul>${items}</ul>` +
    `<a href="${href}" data-blog-service-box class="blog-service-box-button"><span>${button}</span>${ARROW}</a>` +
    `</aside>\n`;
  return html.slice(0, position) + aside + html.slice(position);
}
