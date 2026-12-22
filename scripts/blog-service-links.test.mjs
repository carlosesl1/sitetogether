import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const data = JSON.parse(read("src/content/blog-service-links.json"));

function loadTs(source, require) {
  const exports = {};
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, { exports, require, URL });
  return exports;
}

const load = (content = data) => loadTs(read("src/lib/blog-service-links.ts"), () => content);

const sample = (link) => ({
  destinations: {
    dpo: {
      href: "/servicos/dpo-as-a-service",
      support: "Apoio",
      button: "Conhecer",
      box: { label: "Serviço", title: "Quadro", accent: "do serviço", items: ["Um", "Dois"] },
    },
  },
  articles: { artigo: { destination: "dpo", question: "Precisa?", link } },
});

test("every article points to a page that exists", () => {
  for (const { href, support, button, box } of Object.values(data.destinations)) {
    assert.ok(box.label && box.title && box.accent && box.items.length === 3, href);
    assert.ok(existsSync(new URL(`src/app${href}/page.tsx`, root)), href);
    assert.ok(support && button);
  }
  for (const [slug, article] of Object.entries(data.articles)) {
    assert.ok(data.destinations[article.destination], slug);
    assert.ok(article.question.endsWith("?"), slug);
    // Articles whose text already leads to the service only change the call to action.
    if (article.link) assert.ok(article.link.text.includes(article.link.anchor), slug);
  }
});

test("articles outside the list keep the default call to action and text", () => {
  const { getServiceCta, applyServiceLink } = load();
  assert.equal(getServiceCta("fora-da-lista").href, "/contato");
  assert.equal(getServiceCta("fora-da-lista").question, "Precisa de um DPO?");
  assert.equal(applyServiceLink("<p>Texto</p>", "fora-da-lista"), "<p>Texto</p>");
});

test("wrap links the words once and never inside another link", () => {
  const { applyServiceLink } = load(sample({ mode: "wrap", text: "Com DPO as a Service, a rotina segue.", anchor: "DPO as a Service", section: "Apoio" }));
  const html = '<p>Outro DPO as a Service.</p><p><a href="/x">DPO as a Service</a>. Com <strong>DPO as a Service</strong>, a rotina&nbsp;segue.</p>';
  const result = applyServiceLink(html, "artigo");
  assert.equal(result.match(/data-blog-service-link/g).length, 1);
  assert.match(result, /<a href="\/x">DPO as a Service<\/a>\. Com <strong><a href="\/servicos\/dpo-as-a-service"/);
});

test("retarget changes only the link with the chosen words", () => {
  const { applyServiceLink } = load(sample({ mode: "retarget", text: "Conheça o DPO as a Service.", anchor: "DPO as a Service", section: "Apoio" }));
  const html = '<p>Leia <a href="/outro">outro texto</a>. Conheça o <a href="/blog/antigo" target="_blank">DPO as a Service</a>.</p>';
  assert.equal(
    applyServiceLink(html, "artigo"),
    '<p>Leia <a href="/outro">outro texto</a>. Conheça o <a href="/servicos/dpo-as-a-service" data-blog-service-link>DPO as a Service</a>.</p>',
  );
});

test("append puts the sentence at the end of the section, before the signature", () => {
  const { applyServiceLink } = load(sample({ mode: "append", text: "Conheça o DPO as a Service.", anchor: "DPO as a Service", section: "Apoio" }));
  const html = "<h2>Apoio</h2><p>Um.</p><p>Dois.</p><p><small>Conteúdo da TOGETHER.</small></p><h2>Fontes</h2><p>Lei.</p>";
  const result = applyServiceLink(html, "artigo");
  assert.match(result, /<p>Dois\.<\/p>\n<p>Conheça o <a [^>]+>DPO as a Service<\/a>\.<\/p><p><small>/);
});

test("append in the last paragraph stays before the author line", () => {
  const { applyServiceLink } = load(sample({ mode: "append", text: "Conheça o DPO as a Service.", anchor: "DPO as a Service", section: "Último parágrafo" }));
  const result = applyServiceLink("<p>Fim.</p><p>Autora: Fulana, DPO</p><p> </p>", "artigo");
  assert.match(result, /<p>Fim\.<\/p>\n<p>Conheça o .*<\/p><p>Autora:/);
});

test("content is kept when the text changed in WordPress", () => {
  for (const mode of ["wrap", "retarget", "append"]) {
    const { applyServiceLink } = load(sample({ mode, text: "Frase antiga com DPO.", anchor: "DPO", section: "Seção antiga" }));
    assert.equal(applyServiceLink("<h2>Nova</h2><p>Outra frase.</p>", "artigo"), "<h2>Nova</h2><p>Outra frase.</p>");
  }
});

const section = (title, words, tag = "h2") => `<${tag}>${title}</${tag}><p>${"texto ".repeat(words)}</p>`;

test("the box opens the section closest to the middle, once", () => {
  const { insertServiceBox } = load(sample());
  const html = section("Um", 40) + section("Dois", 40) + section("Três", 40) + section("Fontes", 10);
  const result = insertServiceBox(html, "artigo");
  assert.equal(result.match(/data-blog-service-box/g).length, 1);
  assert.match(result, /<\/aside>\n<h2>Dois<\/h2>/);
  assert.equal(result.replace(/<aside[\s\S]*<\/aside>\n/, ""), html);
});

test("the box uses an h3 only when no h2 is near the middle", () => {
  const { insertServiceBox } = load(sample());
  const html = section("Um", 10) + section("Parte", 40, "h3") + section("Outra", 50, "h3") + section("Dois", 10);
  assert.match(insertServiceBox(html, "artigo"), /<\/aside>\n<h3>Outra<\/h3>/);
});

test("no box in short articles, before closing sections or outside the list", () => {
  const { insertServiceBox } = load(sample());
  for (const html of ["<p>Curto.</p>", section("Um", 40) + section("Perguntas frequentes", 40), section("Um", 40) + section("Como a TOGETHER pode apoiar", 40)]) {
    assert.equal(insertServiceBox(html, "artigo"), html);
  }
  const long = section("Um", 40) + section("Dois", 40);
  assert.equal(insertServiceBox(long, "fora-da-lista"), long);
});

test("site pages are not rewritten as blog articles", () => {
  const page = read("src/app/blog/[slug]/page.tsx");
  const start = page.indexOf("const SITE_PAGES");
  const source = page.slice(start, page.indexOf("function processContentForToC"));
  const { normalizePostLinks } = loadTs(`${source}\nexport { normalizePostLinks };`);
  const href = (url) => normalizePostLinks(`<a href="${url}">x</a>`);
  assert.equal(href("https://togetherprivacy.tech/contato"), '<a href="https://togetherprivacy.tech/contato">x</a>');
  assert.equal(href("https://togetherprivacy.tech/eca-digital/"), '<a href="https://togetherprivacy.tech/eca-digital/">x</a>');
  assert.equal(href("https://togetherprivacy.tech/artigo-antigo/"), '<a href="/blog/artigo-antigo">x</a>');
});
