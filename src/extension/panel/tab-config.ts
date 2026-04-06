export type TabId = "summary" | "apply" | "match" | "chat";

export const TABS: { id: TabId; label: string; hint: string }[] = [
  {
    id: "summary",
    label: "Insight",
    hint: "Plain-language overview of this posting",
  },
  {
    id: "apply",
    label: "Apply",
    hint: "Draft replies for application questions on the page",
  },
  {
    id: "match",
    label: "Match",
    hint: "How your resume lines up with this role",
  },
  {
    id: "chat",
    label: "Ask",
    hint: "Questions about the job and your background",
  },
];
