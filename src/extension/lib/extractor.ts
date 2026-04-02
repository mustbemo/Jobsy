import type { JobData } from "./types";

function textOf(el: Element | null): string {
  return el?.textContent?.trim() ?? "";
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
    const text = textOf(el);
    if (text.length > 2 && text.length < 200) return text;
  }

  // Only use bare h1 if the page is a confirmed job page (caller already checked)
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
    const text = textOf(el);
    if (text.length > 1 && text.length < 100) return text;
  }

  // Look for company link near h1
  const h1 = document.querySelector("h1");
  if (h1) {
    const sibling = h1.nextElementSibling;
    if (sibling) {
      const link = sibling.querySelector('a[href*="/company/"]');
      if (link) {
        const text = textOf(link);
        if (text.length > 1 && text.length < 100) return text;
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
    const text = textOf(el);
    if (text.length > 1 && text.length < 150) return text;
  }

  return "";
}

function extractDescription(): string {
  const selectors = [
    '[class*="description"]',
    '[data-test*="description"]',
    '[class*="jobDescription"]',
    '[class*="job-description"]',
    'article',
  ];

  for (const sel of selectors) {
    const els = document.querySelectorAll(sel);
    for (const el of els) {
      const text = textOf(el);
      if (text.length > 200) return text;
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
        const text = textOf(parent);
        if (text.length > 20) return text;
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
  } catch { /* ignore malformed URLs */ }

  // /jobs/SOME-SLUG (not just /jobs or /jobs?)
  if (/\/jobs\/[a-zA-Z0-9]/.test(url)) return true;
  if (/\/company\/[^/]+\/jobs\//.test(url)) return true;

  return false;
}

export function extractJobData(): JobData | null {
  if (!isWellfoundJobPage()) return null;

  const jsonLd = tryJsonLd();
  const title = jsonLd.title || extractTitle();
  const company = jsonLd.company || extractCompany();
  const location = jsonLd.location || extractLocation();
  const description = jsonLd.description || extractDescription();
  const requirements = extractRequirements(description);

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
