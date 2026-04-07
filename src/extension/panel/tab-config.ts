export type TabId = "summary" | "apply" | "match" | "chat";

export const TABS: { id: TabId; label: string; hint: string }[] = [
  {
    id: "summary",
    label: "Insight",
    hint: "Plain-English summary of this job posting",
  },
  {
    id: "apply",
    label: "Apply",
    hint: "Suggested answers for this job’s application form",
  },
  {
    id: "match",
    label: "Match",
    hint: "How your resume lines up with this job",
  },
  {
    id: "chat",
    label: "Ask",
    hint: "Questions about the job and your background",
  },
];
