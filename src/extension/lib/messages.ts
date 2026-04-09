export const MSG = {
  TOGGLE_INJECTED_SIDEBAR: "MAINA_TOGGLE_INJECTED_SIDEBAR",
  GET_JOB_DATA: "MAINA_GET_JOB_DATA",
  JOB_DATA_RESULT: "MAINA_JOB_DATA_RESULT",
  TAB_URL_CHANGED: "MAINA_TAB_URL_CHANGED",
  EXTRACT_APPLY_FIELDS: "MAINA_EXTRACT_APPLY_FIELDS",
  APPLY_FIELDS_RESULT: "MAINA_APPLY_FIELDS_RESULT",
  FILL_APPLY_FIELDS: "MAINA_FILL_APPLY_FIELDS",
  OPEN_WEB_TAB: "MAINA_OPEN_WEB_TAB",
  /** Ask the service worker to test an OpenRouter key (avoids CORS). */
  OPENROUTER_TEST: "MAINA_OPENROUTER_TEST",
  /** Proxy Jobsy API through the service worker (required on https pages → http localhost; avoids CORS). */
  MAINA_API_REQUEST: "MAINA_MAINA_API_REQUEST",
  /** Multipart upload (resume) via service worker — avoids CORS and preserves FormData boundaries. */
  MAINA_API_FILE_UPLOAD: "MAINA_MAINA_API_FILE_UPLOAD",
  /** Service worker notifies Wellfound tabs to reload account snapshot from storage. */
  BROADCAST_ACCOUNT_UPDATED: "MAINA_BROADCAST_ACCOUNT_UPDATED",
  MAINA_ACCOUNT_UPDATED: "MAINA_ACCOUNT_UPDATED",
} as const;

export type TabUrlChangedMessage = {
  type: typeof MSG.TAB_URL_CHANGED;
  url: string;
};
