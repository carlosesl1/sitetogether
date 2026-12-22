import serviceLinks from "../content/blog-service-links.json";

/**
 * Leads each blog article to the page that solves its subject.
 *
 * `blog-service-links.json` holds, per slug, the question shown in the call to
 * action and where the in-text link goes. Articles left out of the file keep
 * the default call to action and their text untouched.
 */

type LinkRule = {
  /** wrap: turn words already in the text into a link. append: add a sentence. */
  mode: "wrap" | "append";
  text: string;
  anchor: string;
  section: string;
};

type Destination = { href: string; support: string; button: string };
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

function sectionEnd(html: string, section: string) {
  if (section === LAST_PARAGRAPH) {
    const last = [...html.matchAll(BLOCK)].filter((block) => plainText(block[0])).at(-1);
    return last ? last.index + last[0].length : -1;
  }

  const headings = [...html.matchAll(/<h2\b[^>]*>[\s\S]*?<\/h2>/gi)];
  const current = headings.findLastIndex((heading) => plainText(heading[0]) === section);
  if (current < 0) return -1;

  const start = headings[current].index + headings[current][0].length;
  const end = headings[current + 1]?.index ?? html.length;
  const blocks = [...html.slice(start, end).matchAll(BLOCK)].filter((block) => {
    const text = plainText(block[0]);
    // The signature line closes the article: the link goes before it.
    return text && !text.startsWith("Conteúdo da TOGETHER");
  });
  const last = blocks.filter((block) => block[1].toLowerCase() === "p").at(-1);
  return last ? start + last.index + last[0].length : -1;
}

export function getServiceCta(slug: string) {
  const article = articles[slug];
  if (!article) return DEFAULT_CTA;
  return { question: article.question, ...destinations[article.destination] };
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

  if (rule.mode === "wrap") {
    const block = [...html.matchAll(BLOCK)].find((item) => plainText(item[0]).includes(rule.text));
    if (!block) return html;
    return html.slice(0, block.index) + wrapAnchor(block[0], rule.anchor, href) + html.slice(block.index + block[0].length);
  }

  const position = sectionEnd(html, rule.section);
  if (position < 0) return html;
  const sentence = rule.text.replace(rule.anchor, () => linkTo(href, rule.anchor));
  return `${html.slice(0, position)}\n<p>${sentence}</p>${html.slice(position)}`;
}
