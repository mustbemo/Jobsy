// @ts-expect-error esbuild loads .mdx as raw text via loader config
import resumeContent from "../data/resume.mdx";

export function getResume(): string {
  return resumeContent as string;
}
