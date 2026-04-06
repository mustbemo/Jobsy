import type { JobData } from "./types";

function textOf(el: Element | null): string {
  return el?.textContent?.trim() ?? "";
}

export function getJobListingSlugFromUrl(href: string): string | null {
  try {
    const u = new URL(href);
    const q = u.searchParams.get("job_listing_slug");
    if (q?.length) return q;
    const m = u.pathname.match(/\/jobs\/([a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)+)\/?$/);
    if (m?.[1]) return m[1];
  } catch {
    /* ignore */
  }
  return null;
}

/** e.g. 3209044-software-engineer -> "Software Engineer" */
export function titleFromListingSlug(slug: string): string {
  const withoutId = slug.replace(/^\d+-/, "");
  return withoutId
    .split("-")
    .filter((w) => w.length > 0)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function slugKeywords(slug: string): string[] {
  return slug
    .replace(/^\d+-/, "")
    .split("-")
    .filter((w) => w.length > 1 && !/^(the|and|or|for|in|at|to)$/i.test(w));
}

function titleMatchesSlugKeywords(title: string, slug: string): boolean {
  const t = title.toLowerCase();
  const kws = slugKeywords(slug);
  if (kws.length === 0) return true;
  const hits = kws.filter((k) => t.includes(k.toLowerCase()));
  return hits.length >= Math.min(2, kws.length) || (kws.length === 1 && hits.length === 1);
}

function findAnchorsForSlug(slug: string): Element[] {
  const out: Element[] = [];
  document.querySelectorAll('a[href*="job_listing_slug="], a[href*="/jobs/"]').forEach((a) => {
    const href = a.getAttribute("href") ?? "";
    if (href.includes(slug)) out.push(a);
  });
  return out;
}

function extractTitleNearSlug(slug: string): string {
  for (const a of findAnchorsForSlug(slug)) {
    let el: Element | null = a;
    for (let d = 0; el && d < 12; d++) {
      const h = el.querySelector?.("h1, h2, h3");
      if (h) {
        const t = textOf(h);
        if (t.length > 2 && t.length < 180) return t;
      }
      const cand = el.querySelector?.(
        '[class*="jobTitle"], [class*="job-title"], [data-test*="title"]',
      );
      if (cand) {
        const t = textOf(cand);
        if (t.length > 2 && t.length < 180) return t;
      }
      el = el.parentElement;
    }
  }
  return "";
}

function tryJsonLd(): Partial<JobData> {
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (const script of scripts) {
    try {
      const data = JSON.parse(script.textContent ?? "");
      if (data["@type"] === "JobPosting") {
        return {
          title: data.title ?? "",
          company: data.hiringOrganization?.name ?? "",
          location: data.jobLocation?.address?.addressLocality ?? "",
          description: data.description ?? "",
        };
      }
    } catch {
      // skip malformed JSON-LD
    }
  }
  return {};
}

function extractTitle(): string {
  const selectors = [
    'h1[class*="title"]',
    'h1[data-test*="title"]',
    '[class*="jobTitle"]',
    '[class*="job-title"]',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t.length > 2 && t.length < 200) return t;
  }

  const h1 = document.querySelector("h1");
  const h1Text = textOf(h1);
  if (h1Text.length > 2 && h1Text.length < 120) return h1Text;

  return "";
}

function isNoiseCompanyString(t: string): boolean {
  const s = t.trim().toLowerCase();
  if (s.length < 2 || s.length > 96) return true;
  return /actively hiring|learn more|employees|save|share|follow|apply now|view \d+ job/i.test(s);
}

function textFromWellfoundCompanyLink(a: HTMLAnchorElement): string {
  const h3 = a.querySelector("h3");
  if (h3) {
    const t = textOf(h3).trim();
    if (!isNoiseCompanyString(t)) return t;
  }
  for (const sp of a.querySelectorAll("span.font-semibold")) {
    const t = textOf(sp).trim();
    if (!isNoiseCompanyString(t)) return t;
  }
  const line = textOf(a).split("\n")[0]?.trim() ?? "";
  if (!isNoiseCompanyString(line)) return line;
  return "";
}

/** Job detail masthead / “About the company” cards use this wrapper. */
function extractCompanyFromStartupHeader(): string {
  const roots = document.querySelectorAll('[data-testid="startup-header"]');
  for (const root of roots) {
    const a = root.querySelector('a[href^="/company/"]');
    if (a instanceof HTMLAnchorElement) {
      const t = textFromWellfoundCompanyLink(a);
      if (t) return t;
    }
  }
  return "";
}

/** Job drawer: company name in `a[href^="/company/"]` next to the logo row. */
function extractCompanyFromDrawerMasthead(): string {
  for (const a of document.querySelectorAll('a[href^="/company/"]')) {
    if (!(a instanceof HTMLAnchorElement)) continue;
    const row = a.closest(".flex.items-center");
    if (!row) continue;
    const t = textFromWellfoundCompanyLink(a);
    if (t) return t;
  }
  return "";
}

/** e.g. `Role Title at Acme` → `Acme` */
function extractCompanyFromJobHeading(): string {
  const h1 = document.querySelector("h1");
  if (!h1) return "";
  const raw = textOf(h1);
  const m = raw.match(/\s+at\s+(.+)$/i);
  if (!m?.[1]) return "";
  const after = m[1].trim();
  if (isNoiseCompanyString(after)) return "";
  return after.length > 1 && after.length < 100 ? after : "";
}

function stripTrailingAtCompany(title: string, company: string): string {
  const t = title.trim();
  const c = company.trim();
  if (!t || !c) return t;
  const esc = c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\s+at\\s+${esc}\\s*$`, "i");
  const next = t.replace(re, "").trim();
  return next.length > 0 ? next : t;
}

function extractCompany(): string {
  const fromStartup = extractCompanyFromStartupHeader();
  if (fromStartup) return fromStartup;

  const fromDrawer = extractCompanyFromDrawerMasthead();
  if (fromDrawer) return fromDrawer;

  const fromH1 = extractCompanyFromJobHeading();
  if (fromH1) return fromH1;

  const selectors = [
    '[class*="companyName"]',
    '[class*="company-name"]',
    '[data-test*="company"]',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t.length > 1 && t.length < 100) return t;
  }

  const h1 = document.querySelector("h1");
  if (h1) {
    const sibling = h1.nextElementSibling;
    if (sibling) {
      const link = sibling.querySelector('a[href*="/company/"]');
      if (link) {
        const t = textOf(link);
        if (t.length > 1 && t.length < 100) return t;
      }
    }
  }

  return "";
}

function extractLocation(): string {
  const selectors = [
    '[class*="location"]',
    '[data-test*="location"]',
    '[class*="jobLocation"]',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    const t = textOf(el);
    if (t.length > 1 && t.length < 150) return t;
  }

  return "";
}

function extractDescription(): string {
  const selectors = [
    '[class*="description"]',
    '[data-test*="description"]',
    '[class*="jobDescription"]',
    '[class*="job-description"]',
    "article",
  ];

  for (const sel of selectors) {
    const els = document.querySelectorAll(sel);
    for (const el of els) {
      const t = textOf(el);
      if (t.length > 200) return t;
    }
  }

  return "";
}

function extractRequirements(fullDescription: string): string {
  const headings = document.querySelectorAll("h2, h3, h4, strong, b");
  const requirementKeywords = [
    "requirement",
    "qualification",
    "what you",
    "who you",
    "must have",
    "nice to have",
    "skills",
    "experience",
  ];

  for (const heading of headings) {
    const headingText = textOf(heading).toLowerCase();
    if (requirementKeywords.some((kw) => headingText.includes(kw))) {
      const parent = heading.parentElement;
      if (parent) {
        const t = textOf(parent);
        if (t.length > 20) return t;
      }
    }
  }

  return fullDescription;
}

export function isWellfoundJobPage(): boolean {
  const url = window.location.href;
  if (!url.includes("wellfound.com")) return false;

  try {
    const params = new URL(url).searchParams;
    if (params.has("job_listing_slug")) return true;
  } catch { /* ignore */ }

  if (/\/jobs\/[a-zA-Z0-9]/.test(url)) return true;
  if (/\/company\/[^/]+\/jobs\//.test(url)) return true;

  return false;
}

export function extractJobData(): JobData | null {
  if (!isWellfoundJobPage()) return null;

  const href = window.location.href;
  const listingSlug = getJobListingSlugFromUrl(href);
  const slugTitle = listingSlug ? titleFromListingSlug(listingSlug) : "";

  const jsonLd = tryJsonLd();
  let title = jsonLd.title || extractTitle();
  const company = jsonLd.company || extractCompany();
  const location = jsonLd.location || extractLocation();
  const description = jsonLd.description || extractDescription();
  const requirements = extractRequirements(description);

  if (listingSlug) {
    const near = extractTitleNearSlug(listingSlug);
    const domOk = title ? titleMatchesSlugKeywords(title, listingSlug) : false;
    const nearOk = near ? titleMatchesSlugKeywords(near, listingSlug) : false;
    if (nearOk) {
      title = near;
    } else if (!domOk && slugTitle) {
      title = slugTitle;
    }
  }

  if (company.trim()) {
    title = stripTrailingAtCompany(title, company);
  }

  if (!title && !description) return null;

  const raw = [
    `Job Title: ${title}`,
    `Company: ${company}`,
    `Location: ${location}`,
    "",
    "Description:",
    description,
    "",
    "Requirements:",
    requirements,
  ].join("\n");

  return {
    title,
    company,
    location,
    description,
    requirements,
    url: window.location.href,
    raw,
  };
}

export type ApplyFormField = {
  index: number;
  /** Question text only (no synthetic “choose one” suffix). */
  label: string;
  kind: "textarea" | "input" | "select";
  /** When set, model must pick one of these verbatim (shown on a separate line in the prompt). */
  choiceOptions?: string[];
};

type ApplyFillTarget =
  | { t: "textarea"; el: HTMLTextAreaElement }
  | { t: "textInput"; el: HTMLInputElement }
  | { t: "select"; el: HTMLSelectElement }
  | { t: "contenteditable"; el: HTMLElement }
  | { t: "radio"; radios: HTMLInputElement[] }
  | { t: "radixRadios"; nodes: HTMLElement[] };

type InternalApplyRow = {
  sortTop: number;
  label: string;
  kind: ApplyFormField["kind"];
  choiceOptions?: string[];
  fill: ApplyFillTarget;
};

/** `/jobs?job_listing_slug=…` — apply UI is already in the slide-in drawer; do not click Apply. */
export function isWellfoundJobsListDrawerUrl(): boolean {
  if (!window.location.href.includes("wellfound.com")) return false;
  try {
    return new URL(window.location.href).searchParams.has("job_listing_slug");
  } catch {
    return false;
  }
}

function isRadioInputUsable(r: HTMLInputElement): boolean {
  if (isElementVisible(r)) return true;
  const lb = r.closest("label");
  if (lb && isElementVisible(lb)) return true;
  const rg = r.closest('[role="radiogroup"]');
  if (rg && isElementVisible(rg)) return true;
  return false;
}

function radiogroupAriaQuestion(group: Element): string {
  const ids = group.getAttribute("aria-labelledby")?.split(/\s+/).filter(Boolean) ?? [];
  const parts = ids.map((id) => textOf(document.getElementById(id)));
  const joined = parts.filter(Boolean).join(" ").trim();
  if (joined.length > 2) return joined;
  return "";
}

function findRadioGroupQuestionLabel(r: HTMLInputElement): string {
  /** Wellfound wraps question + radiogroup in one outer `<label>`; `findLabelFor(radio)` would return "Yes". */
  const outer = r.closest("label");
  if (outer && outer.querySelectorAll('input[type="radio"]').length >= 2) {
    const rg = r.closest('[data-test^="RadioGroup-"], [role="radiogroup"]');
    if (rg && outer.contains(rg)) {
      const heading = outer.querySelector(":scope > .mb-1");
      if (heading) {
        const t = textOf(heading).replace(/\s+/g, " ").trim();
        if (t.length > 3 && t.length < 800) return t;
      }
      for (const child of outer.children) {
        if (child === rg || (child instanceof HTMLElement && child.contains(rg))) continue;
        const t = textOf(child).replace(/\s+/g, " ").trim();
        if (t.length > 8 && t.length < 800) return t;
      }
    }
  }

  const fs = r.closest("fieldset");
  const leg = fs?.querySelector("legend");
  if (leg) {
    const t = textOf(leg);
    if (t.length > 2) return t;
  }
  const rg = r.closest('[role="radiogroup"]');
  if (rg) {
    const t = radiogroupAriaQuestion(rg);
    if (t.length > 2) return t;
  }
  let sib: Element | null = rg?.previousElementSibling ?? r.parentElement?.previousElementSibling ?? null;
  for (let i = 0; sib && i < 5; i++) {
    const t = textOf(sib);
    if (t.length > 8 && t.length < 800) return t;
    sib = sib.previousElementSibling;
  }
  return findLabelFor(r);
}

/** Option text for one radio — never use `closest("label")` (Wellfound nests radios inside a question wrapper label). */
function collectRadioOptionLabel(r: HTMLInputElement): string {
  const id = r.getAttribute("id");
  if (id) {
    const lb = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (lb) {
      const t = textOf(lb).replace(/\s+/g, " ").trim();
      if (t.length > 0 && t.length < 80) return t;
    }
  }
  const next = r.nextElementSibling;
  if (next?.tagName === "LABEL") {
    const t = textOf(next).replace(/\s+/g, " ").trim();
    if (t.length > 0 && t.length < 80) return t;
  }
  const prev = r.previousElementSibling;
  if (prev?.tagName === "LABEL") {
    const t = textOf(prev).replace(/\s+/g, " ").trim();
    if (t.length > 0 && t.length < 80) return t;
  }
  const aria = r.getAttribute("aria-label")?.replace(/\s+/g, " ").trim();
  if (aria && aria.length > 0 && aria.length < 80) return aria;
  const val = r.value?.trim() ?? "";
  if (val && !/^\d+$/.test(val)) return val;
  return val || "";
}

function collectRadioOptionLabels(rs: HTMLInputElement[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of rs) {
    const clean = collectRadioOptionLabel(r).trim();
    if (clean.length === 0) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function radiogroupHasUsableNativeRadio(group: Element): boolean {
  return [...group.querySelectorAll('input[type="radio"]')].some(
    (n) => n instanceof HTMLInputElement && isRadioInputUsable(n),
  );
}

function findLabelFor(el: Element): string {
  const id = el.getAttribute("id");
  if (id) {
    const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (label) return textOf(label);
  }

  let parent = el.parentElement;
  for (let depth = 0; parent && depth < 6; depth++) {
    const label = parent.querySelector(":scope > label, label");
    if (label && label !== el) {
      const t = textOf(label);
      if (t.length > 2) return t;
    }
    const legend = parent.querySelector("legend");
    if (legend) return textOf(legend);

    const prev = parent.previousElementSibling;
    if (prev) {
      const t = textOf(prev);
      if (t.length > 3 && t.length < 500) return t;
    }
    parent = parent.parentElement;
  }

  const placeholder = el.getAttribute("placeholder");
  if (placeholder) return placeholder;

  const aria = el.getAttribute("aria-label");
  if (aria) return aria;

  return `Field ${(el as HTMLInputElement).name || "?"}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isElementVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = window.getComputedStyle(el);
  if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.05) return false;
  let p: HTMLElement | null = el;
  while (p) {
    if (p.getAttribute("aria-hidden") === "true") return false;
    p = p.parentElement;
  }
  return true;
}

/** Light DOM + shadow roots (Wellfound / Radix often portals into shadow or nested trees). */
function querySelectorAllDeep(root: Document | Element | ShadowRoot, selector: string): Element[] {
  const out: Element[] = [];
  function visit(node: Document | Element | ShadowRoot) {
    try {
      node.querySelectorAll(selector).forEach((e) => out.push(e));
    } catch {
      return;
    }
    node.querySelectorAll("*").forEach((el) => {
      if (el.shadowRoot) visit(el.shadowRoot);
    });
  }
  visit(root);
  return out;
}

const ALLOWED_TEXT_INPUT_TYPES = new Set([
  "text",
  "email",
  "url",
  "tel",
  "number",
  "search",
  "date",
  "month",
  "week",
  "datetime-local",
  "",
]);

function gatherVisibleApplyRootCandidates(): HTMLElement[] {
  const selectors = [
    '[role="dialog"]',
    "[aria-modal=\"true\"]",
    '[data-slot="dialog-content"]',
    '[data-slot="sheet-content"]',
    "[data-vaul-drawer-wrapper]",
    "[data-vaul-drawer]",
  ];
  const seen = new Set<HTMLElement>();
  for (const sel of selectors) {
    try {
      document.querySelectorAll(sel).forEach((el) => {
        if (el instanceof HTMLElement && isElementVisible(el)) seen.add(el);
      });
    } catch {
      /* bad selector in older browsers */
    }
  }
  return [...seen];
}

function isUsableContentEditable(el: HTMLElement): boolean {
  if (el.getAttribute("contenteditable") !== "true") return false;
  if (!isElementVisible(el)) return false;
  const r = el.getBoundingClientRect();
  return r.height >= 18 && r.width >= 40;
}

function collectApplyFieldRows(container: HTMLElement): InternalApplyRow[] {
  const internal: InternalApplyRow[] = [];

  const pushRow = (
    el: Element,
    label: string,
    kind: ApplyFormField["kind"],
    fill: ApplyFillTarget,
    choiceOptions?: string[],
  ) => {
    const t = label.trim();
    if (t.length === 0) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    internal.push({
      sortTop: top,
      label: t,
      kind,
      ...(choiceOptions?.length ? { choiceOptions } : {}),
      fill,
    });
  };

  const candidates = querySelectorAllDeep(
    container,
    "textarea, select, input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]):not([type=image]), [contenteditable=\"true\"]",
  );

  for (const raw of candidates) {
    if (!(raw instanceof HTMLElement) || !isElementVisible(raw)) continue;

    if (raw instanceof HTMLTextAreaElement) {
      pushRow(raw, findLabelFor(raw), "textarea", { t: "textarea", el: raw });
      continue;
    }
    if (raw instanceof HTMLSelectElement) {
      pushRow(raw, findLabelFor(raw), "select", { t: "select", el: raw });
      continue;
    }
    if (raw instanceof HTMLInputElement) {
      const type = (raw.type || "text").toLowerCase();
      if (ALLOWED_TEXT_INPUT_TYPES.has(type)) {
        pushRow(raw, findLabelFor(raw), "input", { t: "textInput", el: raw });
      }
      continue;
    }
    if (isUsableContentEditable(raw)) {
      pushRow(raw, findLabelFor(raw), "input", { t: "contenteditable", el: raw });
    }
  }

  const radios = querySelectorAllDeep(container, 'input[type="radio"]') as HTMLInputElement[];
  const byName = new Map<string, HTMLInputElement[]>();
  for (const r of radios) {
    if (!isRadioInputUsable(r)) continue;
    const name = r.name;
    if (!name) continue;
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name)!.push(r);
  }
  for (const [name, rsUnsorted] of byName) {
    const rs = [...rsUnsorted].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
    );
    const first = rs[0];
    const q = findRadioGroupQuestionLabel(first);
    const opts = collectRadioOptionLabels(rs);
    const label = q.trim() || `Choice: ${name}`;
    pushRow(first, label, "select", { t: "radio", radios: rs }, opts.length > 0 ? opts : undefined);
  }

  const seenCustomGroups = new WeakSet<HTMLElement>();
  for (const group of querySelectorAllDeep(container, '[role="radiogroup"]')) {
    if (!(group instanceof HTMLElement) || !isElementVisible(group)) continue;
    if (radiogroupHasUsableNativeRadio(group)) continue;
    const roptions = [...group.querySelectorAll('[role="radio"]')].filter(isElementVisible);
    if (roptions.length < 2) continue;
    if (seenCustomGroups.has(group)) continue;
    seenCustomGroups.add(group);

    let q = radiogroupAriaQuestion(group);
    if (q.length < 3) {
      const prev = group.previousElementSibling;
      q = textOf(prev);
    }
    const opts = roptions
      .map((n) => textOf(n).replace(/\s+/g, " ").trim())
      .filter((t) => t.length > 0 && t.length < 80);
    const qLabel = q.length > 2 ? q : "Question";
    pushRow(
      group,
      qLabel,
      "select",
      { t: "radixRadios", nodes: roptions as HTMLElement[] },
      opts.length > 0 ? opts : undefined,
    );
  }

  internal.sort((a, b) => a.sortTop - b.sortTop);
  return internal;
}

function rowsToApplyFormFields(rows: InternalApplyRow[]): ApplyFormField[] {
  return rows.map((f, i) => ({
    index: i,
    label: f.label,
    kind: f.kind,
    ...(f.choiceOptions?.length ? { choiceOptions: f.choiceOptions } : {}),
  }));
}

function collectApplyFieldsFromRoot(container: HTMLElement): ApplyFormField[] {
  return rowsToApplyFormFields(collectApplyFieldRows(container));
}

function pickBestApplyRoot(): { root: HTMLElement; count: number } | null {
  const candidates = gatherVisibleApplyRootCandidates();
  let best: HTMLElement | null = null;
  let bestCount = 0;
  for (const c of candidates) {
    const n = collectApplyFieldsFromRoot(c).length;
    if (n > bestCount) {
      bestCount = n;
      best = c;
    }
  }
  if (best && bestCount > 0) return { root: best, count: bestCount };
  return null;
}

/** Dedicated job pages sometimes mount inputs in a fixed layer that is not under `[role=dialog]`. */
function pickLargestViewportFieldContainer(): { root: HTMLElement; count: number } | null {
  let best: HTMLElement | null = null;
  let bestCount = 0;
  const w = window.innerWidth;
  const h = window.innerHeight;

  for (const el of document.body.querySelectorAll("*")) {
    if (!(el instanceof HTMLElement) || !isElementVisible(el)) continue;
    const s = window.getComputedStyle(el);
    if (s.position !== "fixed" && s.position !== "sticky") continue;
    const r = el.getBoundingClientRect();
    if (r.width < w * 0.32 || r.height < h * 0.18) continue;

    const n = collectApplyFieldsFromRoot(el).length;
    if (n > bestCount) {
      bestCount = n;
      best = el;
    }
  }

  if (best && bestCount > 0) return { root: best, count: bestCount };
  return null;
}

function normalizeAnswerToken(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/^["']|["']$/g, "")
    .replace(/[.!?;:]+$/g, "")
    .trim()
    .toLowerCase();
}

function setNativeFormValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const desc = Object.getOwnPropertyDescriptor(proto, "value");
  desc?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function pickRadioForAnswer(
  radios: HTMLInputElement[],
  answer: string,
  choiceOptions?: string[],
): HTMLInputElement | null {
  const a = normalizeAnswerToken(answer);
  if (!a) return null;

  for (const r of radios) {
    const lbl = normalizeAnswerToken(collectRadioOptionLabel(r));
    if (lbl && lbl === a) return r;
  }

  if (choiceOptions) {
    for (const opt of choiceOptions) {
      if (normalizeAnswerToken(opt) !== a) continue;
      for (const r of radios) {
        if (normalizeAnswerToken(collectRadioOptionLabel(r)) === normalizeAnswerToken(opt)) return r;
      }
    }
  }

  for (const r of radios) {
    const lbl = normalizeAnswerToken(collectRadioOptionLabel(r));
    if (lbl.length >= 2 && (a.includes(lbl) || lbl.includes(a))) return r;
  }

  for (const r of radios) {
    if (normalizeAnswerToken(r.value) === a) return r;
  }

  return null;
}

function activateRadioInput(r: HTMLInputElement): void {
  if (r.disabled) {
    r.removeAttribute("disabled");
    r.disabled = false;
  }
  const id = r.getAttribute("id");
  if (id) {
    const lb = document.querySelector(`label[for="${CSS.escape(id)}"]`);
    if (lb instanceof HTMLElement) {
      lb.click();
      if (r.checked) return;
    }
  }
  r.click();
  if (!r.checked) {
    r.checked = true;
    r.dispatchEvent(new Event("input", { bubbles: true }));
    r.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function fillSelectElement(el: HTMLSelectElement, answer: string): boolean {
  const a = normalizeAnswerToken(answer);
  for (let i = 0; i < el.options.length; i++) {
    const opt = el.options[i];
    const t = normalizeAnswerToken(opt.textContent || "");
    const v = normalizeAnswerToken(opt.value);
    if (t === a || v === a || (t.length >= 2 && (a.includes(t) || t.includes(a)))) {
      el.selectedIndex = i;
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }
  }
  return false;
}

function fillRadixRadioGroup(nodes: HTMLElement[], answer: string, choiceOptions?: string[]): boolean {
  const a = normalizeAnswerToken(answer);
  for (const n of nodes) {
    const t = normalizeAnswerToken(textOf(n));
    if (t && (t === a || a.includes(t) || t.includes(a))) {
      n.click();
      return true;
    }
  }
  if (choiceOptions) {
    for (const opt of choiceOptions) {
      if (normalizeAnswerToken(opt) !== a) continue;
      for (const n of nodes) {
        if (normalizeAnswerToken(textOf(n)) === normalizeAnswerToken(opt)) {
          n.click();
          return true;
        }
      }
    }
  }
  return false;
}

function applyAnswerToRow(row: InternalApplyRow, answer: string): boolean {
  const trimmed = answer.trim();
  if (!trimmed) return false;
  const { fill, choiceOptions } = row;

  switch (fill.t) {
    case "textarea":
      setNativeFormValue(fill.el, trimmed);
      return true;
    case "textInput":
      setNativeFormValue(fill.el, trimmed);
      return true;
    case "select":
      return fillSelectElement(fill.el, trimmed);
    case "contenteditable": {
      const el = fill.el;
      el.focus();
      el.textContent = trimmed;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }
    case "radio": {
      const pick = pickRadioForAnswer(fill.radios, trimmed, choiceOptions);
      if (!pick) return false;
      activateRadioInput(pick);
      return true;
    }
    case "radixRadios":
      return fillRadixRadioGroup(fill.nodes, trimmed, choiceOptions);
  }
}

/** Writes drafted answers into the visible apply form (same field order as extraction). */
export function fillApplyFormFields(answers: { i: number; a: string }[]): {
  ok: boolean;
  message: string;
  filled?: number;
} {
  const best = pickBestApplyRoot() ?? pickLargestViewportFieldContainer();
  if (!best?.root) {
    return {
      ok: false,
      message: "No application form is visible. Open the apply drawer or modal first.",
    };
  }
  const rows = collectApplyFieldRows(best.root);
  if (rows.length === 0) {
    return { ok: false, message: "No fields found to fill." };
  }

  const byI = new Map<number, string>();
  for (const { i, a } of answers) {
    const t = a.trim();
    if (t.length > 0) byI.set(i, a);
  }

  let filled = 0;
  for (let idx = 0; idx < rows.length; idx++) {
    const raw = byI.get(idx);
    if (raw === undefined) continue;
    if (applyAnswerToRow(rows[idx], raw)) filled++;
  }

  if (filled === 0) {
    return {
      ok: false,
      message: "Could not apply any answers. The form may have changed — regenerate drafts and try again.",
    };
  }
  return { ok: true, message: `Filled ${filled} field(s) on the page.`, filled };
}

export async function extractApplyFormFields(): Promise<{
  ok: boolean;
  fields: ApplyFormField[];
  message: string;
}> {
  const skipApplyClick = isWellfoundJobsListDrawerUrl();

  if (!skipApplyClick) {
    const applyButtons = document.querySelectorAll("button, a");
    let applyButton: Element | null = null;

    for (const btn of applyButtons) {
      const t = textOf(btn).toLowerCase();
      if (t.includes("apply") && !t.includes("applied") && !t.includes("login")) {
        applyButton = btn;
        break;
      }
    }

    if (!applyButton) {
      return { ok: false, fields: [], message: "Could not find the Apply button on this page." };
    }

    (applyButton as HTMLElement).click();
  }

  const deadline = Date.now() + 9000;
  let best: { root: HTMLElement; count: number } | null = null;

  while (Date.now() < deadline) {
    await sleep(skipApplyClick && best === null ? 60 : 220);
    best = pickBestApplyRoot();
    if (!best || best.count === 0) best = pickLargestViewportFieldContainer();
    if (best && best.count > 0) break;
  }

  if (!best || best.count === 0) {
    if (skipApplyClick) {
      return {
        ok: false,
        fields: [],
        message:
          "No application fields found. Open this job’s apply form in the side panel (drawer) first, then try again.",
      };
    }
    const anyDialog = gatherVisibleApplyRootCandidates().length > 0;
    if (!anyDialog) {
      return { ok: false, fields: [], message: "Apply modal did not open. Try clicking Apply manually first." };
    }
    return { ok: false, fields: [], message: "No application fields found in the modal." };
  }

  const fields = collectApplyFieldsFromRoot(best.root);

  if (fields.length === 0) {
    return { ok: false, fields: [], message: "No application fields found in the modal." };
  }

  return { ok: true, fields, message: `Found ${fields.length} field(s)` };
}
