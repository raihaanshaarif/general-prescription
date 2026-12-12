/**
 * Allowlist sanitizer for the rich-text print header/footer HTML (written by the TipTap editor).
 * Only simple formatting tags survive, every attribute is dropped except a text-align style,
 * and anything that is not a recognised tag is escaped. Runs on the server and in the browser.
 */
const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "span", "div",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote",
  "hr", "code", "pre", "sub", "sup",
]);
const VOID_TAGS = new Set(["br", "hr"]);
// Tags whose content is dropped together with the tag.
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "textarea", "title", "svg", "math"]);
const TAG_RE = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/;
const ALIGN_RE = /text-align\s*:\s*(left|right|center|justify)/i;

const escapeText = (s: string) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sanitizeHtml(input: string | null | undefined): string {
  if (!input) return "";
  let out = "";
  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf("<", i);
    if (lt === -1) {
      out += escapeText(input.slice(i));
      break;
    }
    out += escapeText(input.slice(i, lt));
    const m = TAG_RE.exec(input.slice(lt));
    if (!m) {
      out += "&lt;";
      i = lt + 1;
      continue;
    }
    const [whole, slash, rawName, attrs] = m;
    const name = rawName.toLowerCase();
    i = lt + whole.length;

    if (DROP_WITH_CONTENT.has(name)) {
      if (!slash) {
        const close = input.toLowerCase().indexOf(`</${name}`, i);
        i = close === -1 ? input.length : (input.indexOf(">", close) + 1 || input.length);
      }
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;

    if (slash) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }
    const align = ALIGN_RE.exec(attrs);
    out += align ? `<${name} style="text-align: ${align[1].toLowerCase()}">` : `<${name}>`;
  }
  return out;
}
