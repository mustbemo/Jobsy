export const MSG = {
  TOGGLE_PANEL: "MAINA_TOGGLE_PANEL",
  GET_PANEL_STATE: "MAINA_GET_PANEL_STATE",
  PANEL_STATE_CHANGED: "MAINA_PANEL_STATE_CHANGED",
  GET_JOB_DATA: "MAINA_GET_JOB_DATA",
  JOB_DATA_RESULT: "MAINA_JOB_DATA_RESULT",
  TAB_URL_CHANGED: "MAINA_TAB_URL_CHANGED",
} as const;

export type PanelStateChangedMessage = {
  type: typeof MSG.PANEL_STATE_CHANGED;
  open: boolean;
};

export type TabUrlChangedMessage = {
  type: typeof MSG.TAB_URL_CHANGED;
  url: string;
};
