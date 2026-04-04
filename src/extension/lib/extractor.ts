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

function extractCompany(): string {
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
  let description = jsonLd.description || extractDescription();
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
  label: string;
  kind: "textarea" | "input" | "select";
};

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

function collectApplyFieldsFromRoot(container: HTMLElement): ApplyFormField[] {
  const fields: ApplyFormField[] = [];
  let idx = 0;

  const candidates = querySelectorAllDeep(
    container,
    "textarea, select, input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]):not([type=image]), [contenteditable=\"true\"]",
  );

  for (const raw of candidates) {
    if (!(raw instanceof HTMLElement) || !isElementVisible(raw)) continue;

    if (raw instanceof HTMLTextAreaElement) {
      fields.push({ index: idx++, label: findLabelFor(raw), kind: "textarea" });
      continue;
    }
    if (raw instanceof HTMLSelectElement) {
      fields.push({ index: idx++, label: findLabelFor(raw), kind: "select" });
      continue;
    }
    if (raw instanceof HTMLInputElement) {
      const type = (raw.type || "text").toLowerCase();
      if (ALLOWED_TEXT_INPUT_TYPES.has(type)) {
        fields.push({ index: idx++, label: findLabelFor(raw), kind: "input" });
      }
      continue;
    }
    if (isUsableContentEditable(raw)) {
      fields.push({ index: idx++, label: findLabelFor(raw), kind: "input" });
    }
  }

  const radios = querySelectorAllDeep(container, 'input[type="radio"]') as HTMLInputElement[];
  const radioNames = new Set<string>();
  for (const r of radios) {
    if (!isElementVisible(r)) continue;
    const name = r.name;
    if (!name || radioNames.has(name)) continue;
    radioNames.add(name);
    const fieldset = r.closest("fieldset");
    const legend = fieldset?.querySelector("legend");
    const label = legend ? textOf(legend) : findLabelFor(r);
    fields.push({ index: idx++, label: label || `Choice: ${name}`, kind: "input" });
  }

  return fields;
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

export async function extractApplyFormFields(): Promise<{
  ok: boolean;
  fields: ApplyFormField[];
  message: string;
}> {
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

  const deadline = Date.now() + 9000;
  let best: { root: HTMLElement; count: number } | null = null;

  while (Date.now() < deadline) {
    await sleep(220);
    best = pickBestApplyRoot();
    if (!best || best.count === 0) best = pickLargestViewportFieldContainer();
    if (best && best.count > 0) break;
  }

  if (!best || best.count === 0) {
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
