import type { ReactNode, SVGProps } from "react";
import type { TabId } from "./tab-config";

type IconProps = SVGProps<SVGSVGElement>;

function TabIconBase({ className, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      className={className ?? "maina-tab-icon"}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export function TabIconInsight(props: IconProps) {
  return (
    <TabIconBase {...props}>
      <path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.84Z" />
      <path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" />
      <path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" />
    </TabIconBase>
  );
}

export function TabIconAnswers(props: IconProps) {
  return (
    <TabIconBase {...props}>
      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.375 2.625a1 1 0 0 1 3 3l-8.005 8.015a2 2 0 0 1-.53.352l-2.431.608a.5.5 0 0 1-.645-.645l.608-2.431a2 2 0 0 1 .352-.53z" />
    </TabIconBase>
  );
}

export function TabIconFit(props: IconProps) {
  return (
    <TabIconBase {...props}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </TabIconBase>
  );
}

export function TabIconAsk(props: IconProps) {
  return (
    <TabIconBase {...props}>
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </TabIconBase>
  );
}

const TAB_ICONS: Record<TabId, (p: IconProps) => React.ReactElement | null> = {
  summary: TabIconInsight,
  apply: TabIconAnswers,
  match: TabIconFit,
  chat: TabIconAsk,
};

export function TabNavIcon({ tabId, ...props }: { tabId: TabId } & IconProps) {
  const Icon = TAB_ICONS[tabId];
  return <Icon {...props} />;
}
