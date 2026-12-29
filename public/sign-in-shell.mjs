// Sign-in page shell (white-label-ui-kit 1.33.0), plain JavaScript with no imports: works in a browser module, in Node
// at build time (static sites), or as a server template helper. Pair it with sign-in-shell.css.
//
//   renderSignInShell(settings)  -> HTML for the whole page body (header, sign-in card, sample panel, welcome panel, footer)
//   signInShellProblems(settings) -> plain-words list of what is missing or not client-friendly ([] when ready)
//   setFooterYear(root)           -> writes this year into every [data-si-year] (the server's year is the fallback)
//   SAMPLE_WORDS                  -> the agreed sample-account wording, the same in every app
//   sampleButtonName(visible, name) -> 1.33.0: a sample button's accessible name, starting with its visible words (WCAG 2.5.3)
//   safeHref(href)                -> the link, or "#" for javascript:, data: and other unsafe schemes (relative paths kept)
//   renderSiteHeader(settings)    -> 1.32.0: the same header on its own, for every page after sign-in (actionsHtml slot for Sign out);
//                                    1.34.0: current (href of the page the person is on) marks that link aria-current="page"
//   renderSiteFooter(settings)    -> 1.32.0: the same footer on its own, for every page of the app
//
// The form and the sample-account buttons are your own HTML (slots formHtml and sample.html), so sign-in keeps
// working exactly as it does now; everything else is text and is escaped.

/** The agreed wording for one-tap sample sign-in, the same in every app. */
export const SAMPLE_WORDS = Object.freeze({
  heading: "Explore with a sample account",
  intro: "Choose an account to see the app as that person would. Everything here is sample information.",
  // the phrase that ENDS a sample button's accessible name: use sampleButtonName(visible, name), never this alone (WCAG 2.5.3)
  button: "Continue as {name}",
  banner: "You are using a sample account. Everything you see is sample information.",
  chip: "Sample",
  off: "Sample accounts are switched off on this site.",
  unknown: "That sample account is not available. Choose another one.",
  failed: "We could not sign you in with that sample account just now. Please try again in a minute.",
  switcher: "Switch sample account",
});

/**
 * 1.33.0 (WCAG 2.5.3, label in name): the accessible name of a sample-account button. It starts with exactly the words the
 * button shows, then SAMPLE_WORDS.button ("Continue as {name}"), so a voice user who says what they see still reaches it.
 * Never put SAMPLE_WORDS.button alone in aria-label when the button shows other words (a name and a role, say).
 *   sampleButtonName("Thabo Mokoena · Agent", "Thabo Mokoena") -> "Thabo Mokoena · Agent. Continue as Thabo Mokoena"
 */
export function sampleButtonName(visible, name, template = SAMPLE_WORDS.button) {
  const shown = String(visible ?? "").replace(/\s+/g, " ").trim().replace(/[.:;,]+$/, "");
  const phrase = String(template).split("{name}").join(String(name ?? "").trim());
  if (!shown) return phrase;
  if (!phrase || shown.toLowerCase().includes(phrase.toLowerCase())) return shown;
  return `${shown}. ${phrase}`;
}

// line icons (same drawings as the kit's Icon), 24 x 24, stroke = currentColor
const ICONS = {
  check: '<path d="M20 6L9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c1.8.8 3 2.6 3.5 5.2"/>',
  file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  message: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.4A8 8 0 1121 12z"/>',
  wallet: '<path d="M3 7a2 2 0 012-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M16 13.5h2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  bell: '<path d="M6 16V11a6 6 0 1112 0v5l2 2H4l2-2z"/><path d="M10 20a2 2 0 004 0"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  tool: '<path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.5-2.5 2.5-2.5z"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5z"/><path d="M4 19a2 2 0 012-2h13"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
};
export const SIGN_IN_ICON_NAMES = Object.freeze(Object.keys(ICONS));

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** A plain inline SVG for one of SIGN_IN_ICON_NAMES (unknown names get the tick). */
export function signInIcon(name) {
  const d = ICONS[name] || ICONS.check;
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
}

/**
 * A link that is safe to put in href: web, mail and phone links, absolute and relative paths ("/help", "./help.html",
 * "../privacy", "privacy.html"), queries and in-page anchors pass unchanged; javascript:, data:, vbscript:, file: and any
 * other scheme become "#" (1.31.0: relative paths were turned into "#" before).
 */
export function safeHref(h) {
  const raw = String(h ?? "").trim();
  if (!raw) return "#";
  // browsers ignore tabs, new lines and control characters inside a URL, so "java\tscript:" is still javascript:
  const probe = raw.replace(/[\u0000-\u0020\u007f]/g, "");
  if (/^\/?\\/.test(probe)) return "#"; // "\\evil.example" and "/\\evil.example" are read as "//evil.example" by browsers
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(probe);
  if (scheme) return /^(?:https?|mailto|tel)$/i.test(scheme[1]) ? raw : "#";
  return raw;
}

/**
 * 1.32.0: the site header on its own, the same markup the sign-in page uses, for every page after sign-in. settings:
 *  appName (required), logoSrc, homeHref ("/"), headerLinks [{label, href}],
 *  logoWordmark (true when the logo image already shows the name: the image gets the name as its alt text and the
 *    name is not written a second time),
 *  actionsHtml (trusted HTML at the end of the header, for example the person's name and a Sign out button),
 *  skip ({href, label}: a skip link before the header), standalone (true: wrapped in <div class="si-chrome"> so the
 *    --si-* colours apply on a page that is not a .si-page).
 * With no actionsHtml the markup is exactly the sign-in page's header.
 */
export function renderSiteHeader(s = {}) {
  const name = s.appName || "";
  // 1.34.0: the page the person is on. `current` names a link's href exactly as given in headerLinks (or a link sets
  // current: true); that link gets aria-current="page" (spoken as "current page") and the .si-current look. No match: no mark.
  const isCurrent = (l) => l.current === true || (typeof s.current === "string" && s.current !== "" && l.href === s.current);
  const links = (s.headerLinks || []).map((l) => `<a href="${esc(safeHref(l.href))}"${isCurrent(l) ? ' class="si-current" aria-current="page"' : ""}>${esc(l.label)}</a>`).join("");
  const nav = links ? `<nav class="si-header-links" aria-label="Site">${links}</nav>` : "";
  const wordmark = Boolean(s.logoSrc) && s.logoWordmark === true;
  const logo = s.logoSrc ? `<img class="si-logo${wordmark ? " si-logo-wordmark" : ""}" src="${esc(s.logoSrc)}" alt="${wordmark ? esc(name) : ""}" width="32" height="32">` : "";
  const end = s.actionsHtml ? `<div class="si-header-end">${nav}<div class="si-header-actions">${s.actionsHtml}</div></div>` : nav;
  const skip = s.skip && s.skip.href ? `<a class="si-skip" href="${esc(safeHref(s.skip.href))}">${esc(s.skip.label || "Skip to the page")}</a>` : "";
  const html = `${skip}<header class="si-header"><div class="si-wrap"><a class="si-brand" href="${esc(safeHref(s.homeHref || "/"))}">${logo}${wordmark ? "" : `<span class="si-name">${esc(name)}</span>`}</a>${end}</div></header>`;
  return s.standalone === true ? `<div class="si-chrome">${html}</div>` : html;
}

/**
 * 1.32.0: the site footer on its own, the same markup the sign-in page uses, for every page of the app. settings:
 *  appName, footer: { owner (appName), year (this year), privacyHref, helpHref, helpLabel ("Help"), contactHref,
 *  contactLabel ("Contact us"), version, poweredBy (exactly true), poweredByText }, standalone (as for the header).
 * Call setFooterYear() after drawing so the year is the browser's.
 */
export function renderSiteFooter(s = {}) {
  const f = s.footer || {};
  const year = f.year || new Date().getFullYear();
  const owner = f.owner || s.appName || "";
  const footLinks = [
    f.privacyHref ? `<a href="${esc(safeHref(f.privacyHref))}">Privacy</a>` : "",
    f.helpHref ? `<a href="${esc(safeHref(f.helpHref))}">${esc(f.helpLabel || "Help")}</a>` : "",
    f.contactHref ? `<a href="${esc(safeHref(f.contactHref))}">${esc(f.contactLabel || "Contact us")}</a>` : "",
  ].join("");
  const credit = [f.poweredBy === true ? esc(f.poweredByText || "Powered by Hydr8 Africa") : "", f.version ? `Version ${esc(f.version)}` : ""]
    .filter(Boolean)
    .join(" · ");
  const html = `<footer class="si-footer"><div class="si-wrap"><p>© <span data-si-year>${esc(year)}</span> ${esc(owner)}. All rights reserved.</p>${footLinks ? `<nav aria-label="Footer">${footLinks}</nav>` : ""}${credit ? `<p class="si-powered">${credit}</p>` : ""}</div></footer>`;
  return s.standalone === true ? `<div class="si-chrome">${html}</div>` : html;
}

/**
 * The whole sign-in page as HTML. settings:
 *  appName (required), logoSrc, logoWordmark, homeHref ("/"), headerLinks [{label, href}],
 *  title ("Sign in to {appName}"), description, formHtml (your form, trusted HTML),
 *  welcome: { eyebrow ("Welcome"), value (one line), lead, features [{icon, title, text}] (3 or 4), audienceTitle ("Who it's for"), audience },
 *  sample: { heading, intro, html (your one-tap buttons, trusted HTML) } or null to leave the panel out,
 *  footer: { owner (appName), year (this year), privacyHref, helpHref, helpLabel ("Help"), contactHref, contactLabel ("Contact us"),
 *            version, poweredBy (exactly true to show "Powered by Hydr8 Africa"; off otherwise), poweredByText }
 */
export function renderSignInShell(s = {}) {
  const name = s.appName || "";
  const w = s.welcome || {};
  const title = s.title || `Sign in to ${name}`;
  const features = (w.features || [])
    .map(
      (x) =>
        `<li><span class="si-icon">${signInIcon(x.icon)}</span><div><h3>${esc(x.title)}</h3>${x.text ? `<p>${esc(x.text)}</p>` : ""}</div></li>`,
    )
    .join("");
  const sample = s.sample
    ? `<section class="si-card si-sample" aria-labelledby="si-sample-title"><h2 id="si-sample-title">${esc(s.sample.heading || SAMPLE_WORDS.heading)}</h2><p>${esc(s.sample.intro || SAMPLE_WORDS.intro)}</p>${s.sample.html || ""}</section>`
    : "";
  const header = renderSiteHeader({ appName: name, logoSrc: s.logoSrc, logoWordmark: s.logoWordmark, homeHref: s.homeHref, headerLinks: s.headerLinks });
  return `<div class="si-page">
<a class="si-skip" href="#si-main">Skip to sign-in</a>
${header}
<main id="si-main" class="si-main" tabindex="-1"><div class="si-wrap si-grid">
<div class="si-column">
<section class="si-card" aria-labelledby="si-title"><h1 id="si-title">${esc(title)}</h1>${s.description ? `<p class="si-desc">${esc(s.description)}</p>` : ""}${s.formHtml || ""}</section>
${sample}
</div>
<section class="si-welcome" aria-labelledby="si-welcome-title"><p class="si-eyebrow">${esc(w.eyebrow || "Welcome")}</p><h2 id="si-welcome-title">${esc(w.value || "")}</h2>${w.lead ? `<p class="si-lead">${esc(w.lead)}</p>` : ""}${features ? `<ul class="si-features">${features}</ul>` : ""}${w.audience ? `<div class="si-audience"><h3>${esc(w.audienceTitle || "Who it’s for")}</h3><p>${esc(w.audience)}</p></div>` : ""}</section>
</div></main>
${renderSiteFooter({ appName: name, footer: s.footer })}
</div>`;
}

const NOT_CLIENT = /\b(?:demo|dummy|fake|made[ -]up|mock|lorem|test(?:ing)?|sandbox|seed(?:ed)?|todo|placeholder)\b/i;

/** What is missing or not client-friendly, in plain words. [] means the page meets the sign-in standard. */
export function signInShellProblems(s = {}) {
  const p = [];
  const w = s.welcome || {};
  const f = s.footer || {};
  if (!s.appName) p.push("Give the app's name (appName): it shows in the header and the footer.");
  if (!w.value) p.push("Add a one-line value statement (welcome.value).");
  const n = (w.features || []).length;
  if (n < 3 || n > 4) p.push(`Show 3 or 4 key features (welcome.features); there are ${n}.`);
  for (const x of w.features || []) if (!x.title) p.push("Every feature needs a short title.");
  if (!w.audience) p.push("Say who it is for in one or two lines (welcome.audience).");
  if (!f.privacyHref) p.push("Link the privacy page in the footer (footer.privacyHref).");
  if (!f.helpHref && !f.contactHref) p.push("Give a way to get help in the footer (footer.helpHref or footer.contactHref).");
  if (!f.version && f.poweredBy !== true) p.push("Show the app's version in the footer (footer.version), or the Powered by line (footer.poweredBy: true) where the app already credits Hydr8.");
  const texts = [s.title, s.description, w.eyebrow, w.value, w.lead, w.audience, s.sample?.heading, s.sample?.intro, f.owner,
    ...(w.features || []).flatMap((x) => [x.title, x.text]), ...(s.headerLinks || []).map((l) => l.label)];
  for (const t of texts) {
    const m = t && String(t).match(NOT_CLIENT);
    if (m) p.push(`Client wording: "${m[0]}" in "${String(t).slice(0, 60)}". Use "sample" or the real words.`);
  }
  // 1.33.0 (WCAG 2.5.3): a sample button's aria-label must start with the words the button shows
  for (const b of labelHidesWords(s.sample?.html)) {
    p.push(`A sample button's spoken name "${b.label.slice(0, 50)}" does not start with the words it shows ("${b.visible.slice(0, 50)}"). Use sampleButtonName(visible, name).`);
  }
  return p;
}

/** 1.33.0: buttons in trusted HTML whose aria-label does not start with their visible words (label in name, WCAG 2.5.3). */
export function labelHidesWords(html) {
  const out = [];
  const plain = (t) => String(t).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  const words = (t) => plain(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  for (const m of String(html || "").matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const a = m[1].match(/\saria-label\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (!a) continue;
    const label = a[2] ?? a[3] ?? "";
    const visible = plain(m[2]);
    if (!visible) continue;
    if (!words(label).startsWith(words(visible))) out.push({ label: plain(label), visible });
  }
  return out;
}

/** Write this year into every [data-si-year] under root (a document or element). Safe to call twice. */
export function setFooterYear(root = typeof document !== "undefined" ? document : null, now = new Date()) {
  if (!root || !root.querySelectorAll) return 0;
  const els = root.querySelectorAll("[data-si-year]");
  els.forEach((el) => { el.textContent = String(now.getFullYear()); });
  return els.length;
}
