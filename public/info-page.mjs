// Help and privacy pages (white-label-ui-kit 1.32.0), plain JavaScript; pair with sign-in-shell.css and info-page.css,
// and keep sign-in-shell.mjs in the same folder.
//
//   renderInfoPage(settings)     -> the page body: the app's header, one card (title, short line, sections) and the footer
//   renderInfoDocument(settings) -> the whole HTML document (head with title, description and the two style sheets)
//   infoPageProblems(settings)   -> what is missing, in plain words ([] when ready)
//
// Loaded in a browser (<script type="module" src="info-page.mjs">) it writes this year into the footer, as the
// hand-made copies did, so a page built at build time stays current.
import { renderSiteFooter, renderSiteHeader, setFooterYear } from "./sign-in-shell.mjs";

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function sectionHtml(x) {
  const paras = (x.paragraphs || []).map((p) => `<p>${esc(p)}</p>`).join("");
  const items = (x.items || []).map((i) => `<li>${esc(i)}</li>`).join("");
  const list = items ? (x.ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`) : "";
  return `${x.heading ? `<h2>${esc(x.heading)}</h2>` : ""}${paras}${list}`;
}

/**
 * settings: appName (required), logoSrc, logoWordmark, homeHref ("./"), headerLinks ([{label: "Sign in", href: "./"}]),
 *  title ("Help"), description (one short line under the title), sections [{heading, paragraphs[], items[], ordered}]
 *  (text, escaped) and/or bodyHtml (trusted HTML after the sections), footer (as renderSiteFooter), skipLabel.
 */
export function renderInfoPage(s = {}) {
  const title = s.title || "Help";
  const header = renderSiteHeader({
    appName: s.appName,
    logoSrc: s.logoSrc,
    logoWordmark: s.logoWordmark,
    homeHref: s.homeHref || "./",
    headerLinks: s.headerLinks || [{ label: "Sign in", href: "./" }],
    current: s.current,   // 1.34.0: e.g. "help.html" on the help page marks that link as the current page
  });
  const body = (s.sections || []).map(sectionHtml).join("") + (s.bodyHtml || "");
  return `<div class="si-page">
<a class="si-skip" href="#si-main">${esc(s.skipLabel || "Skip to the page")}</a>
${header}
<main id="si-main" class="si-main" tabindex="-1"><div class="si-wrap"><section class="si-card si-info" aria-labelledby="si-title"><h1 id="si-title">${esc(title)}</h1>${s.description ? `<p class="si-desc">${esc(s.description)}</p>` : ""}${body}</section></div></main>
${renderSiteFooter({ appName: s.appName, footer: s.footer })}
</div>`;
}

/** The whole document. Extra settings: lang ("en"), cssBase ("" : folder of the two style sheets), scriptSrc ("info-page.mjs"; null for none), headHtml (trusted). */
export function renderInfoDocument(s = {}) {
  const title = s.title || "Help";
  const base = s.cssBase || "";
  const script = s.scriptSrc === null ? "" : `\n<script type="module" src="${esc(s.scriptSrc || "info-page.mjs")}"></script>`;
  return `<!doctype html>
<html lang="${esc(s.lang || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · ${esc(s.appName || "")}</title>${s.description ? `<meta name="description" content="${esc(s.description)}">` : ""}
<link rel="stylesheet" href="${esc(base)}sign-in-shell.css"><link rel="stylesheet" href="${esc(base)}info-page.css">${s.headHtml || ""}
</head>
<body class="si-info-body">
${renderInfoPage(s)}${script}
</body></html>
`;
}

/** What the page still lacks, in plain words. */
export function infoPageProblems(s = {}) {
  const p = [];
  const f = s.footer || {};
  if (!s.appName) p.push("Give the app's name (appName): it shows in the header and the footer.");
  if (!(s.sections || []).length && !s.bodyHtml) p.push("Add the page's words (sections or bodyHtml).");
  if (!f.privacyHref) p.push("Link the privacy page in the footer (footer.privacyHref).");
  if (!f.helpHref && !f.contactHref) p.push("Give a way to get help in the footer (footer.helpHref or footer.contactHref).");
  if (!f.version && f.poweredBy !== true) p.push("Show the app's version in the footer (footer.version), or the Powered by line where the app already credits Hydr8.");
  return p;
}

if (typeof document !== "undefined") setFooterYear();
