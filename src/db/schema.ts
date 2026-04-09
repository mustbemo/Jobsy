import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

// --- Better Auth (generated shape; do not rename model keys used by the adapter) ---
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// --- Candidate profile (1:1 with user) ---
export const profiles = pgTable("profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  headline: text("headline"),
  summary: text("summary"),
  phone: text("phone"),
  linkedinUrl: text("linkedin_url"),
  portfolioUrl: text("portfolio_url"),
  city: text("city"),
  country: text("country"),
  willingToRelocate: boolean("willing_to_relocate").default(false).notNull(),
  yearsExperience: integer("years_experience"),
  noticePeriodWeeks: integer("notice_period_weeks"),
  workAuthorization: text("work_authorization"),
  /** 0 = not started; 1–5 = step completed through that index; 6 = finished review */
  onboardingStep: integer("onboarding_step").default(0).notNull(),
  onboardingCompletedAt: timestamp("onboarding_completed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const workExperiences = pgTable(
  "work_experiences",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    company: text("company").notNull(),
    title: text("title").notNull(),
    employmentType: text("employment_type"),
    location: text("location"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    isCurrent: boolean("is_current").default(false).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("work_experiences_userId_idx").on(table.userId)],
);

export const educations = pgTable(
  "educations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    institution: text("institution").notNull(),
    degree: text("degree"),
    fieldOfStudy: text("field_of_study"),
    startDate: text("start_date"),
    endDate: text("end_date"),
    isCurrent: boolean("is_current").default(false).notNull(),
    gpa: text("gpa"),
    description: text("description"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("educations_userId_idx").on(table.userId)],
);

export const userSkills = pgTable(
  "user_skills",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category"),
    years: integer("years"),
    level: text("level"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("user_skills_userId_idx").on(table.userId)],
);

export const jobPreferences = pgTable("job_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  desiredTitles: jsonb("desired_titles")
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  seniority: text("seniority"),
  employmentTypes: jsonb("employment_types")
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  remotePreference: text("remote_preference"),
  preferredLocations: jsonb("preferred_locations")
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  salaryMin: integer("salary_min"),
  salaryMax: integer("salary_max"),
  currency: text("currency").default("USD").notNull(),
  companySizes: jsonb("company_sizes")
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  industries: jsonb("industries")
    .$type<string[]>()
    .notNull()
    .$defaultFn(() => []),
  equityInterest: boolean("equity_interest"),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const userRelations = relations(user, ({ many, one }) => ({
  sessions: many(session),
  accounts: many(account),
  profile: one(profiles, {
    fields: [user.id],
    references: [profiles.userId],
  }),
  workExperiences: many(workExperiences),
  educations: many(educations),
  skills: many(userSkills),
  jobPreferences: one(jobPreferences, {
    fields: [user.id],
    references: [jobPreferences.userId],
  }),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const profilesRelations = relations(profiles, ({ one }) => ({
  user: one(user, {
    fields: [profiles.userId],
    references: [user.id],
  }),
}));

export const workExperiencesRelations = relations(workExperiences, ({ one }) => ({
  user: one(user, {
    fields: [workExperiences.userId],
    references: [user.id],
  }),
}));

export const educationsRelations = relations(educations, ({ one }) => ({
  user: one(user, {
    fields: [educations.userId],
    references: [user.id],
  }),
}));

export const userSkillsRelations = relations(userSkills, ({ one }) => ({
  user: one(user, {
    fields: [userSkills.userId],
    references: [user.id],
  }),
}));

export const jobPreferencesRelations = relations(jobPreferences, ({ one }) => ({
  user: one(user, {
    fields: [jobPreferences.userId],
    references: [user.id],
  }),
}));

// --- Extension side-panel accounts (username/password; synced encrypted blob) ---
export const extensionAccounts = pgTable("extension_accounts", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const extensionAuthSessions = pgTable(
  "extension_auth_sessions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => extensionAccounts.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("extension_auth_sessions_accountId_idx").on(table.accountId)],
);

export const extensionSyncedData = pgTable("extension_synced_data", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => extensionAccounts.id, { onDelete: "cascade" }),
  /**
   * Client-encrypted JSON vault only — there is no plaintext `openrouter_api_key` column.
   * After sign-up, the extension PUTs ciphertext here; decrypt with the user password in the client.
   * The OpenRouter key (and profile) live inside this blob, not in `profiles` / Better Auth tables.
   */
  encryptedPayload: text("encrypted_payload"),
  updatedAt: timestamp("updated_at").defaultNow().notNull().$onUpdate(() => new Date()),
});

export const extensionAccountsRelations = relations(extensionAccounts, ({ many, one }) => ({
  sessions: many(extensionAuthSessions),
  syncedData: one(extensionSyncedData, {
    fields: [extensionAccounts.id],
    references: [extensionSyncedData.accountId],
  }),
}));

export const extensionAuthSessionsRelations = relations(extensionAuthSessions, ({ one }) => ({
  account: one(extensionAccounts, {
    fields: [extensionAuthSessions.accountId],
    references: [extensionAccounts.id],
  }),
}));

export const extensionSyncedDataRelations = relations(extensionSyncedData, ({ one }) => ({
  account: one(extensionAccounts, {
    fields: [extensionSyncedData.accountId],
    references: [extensionAccounts.id],
  }),
}));

/** Schema object passed to Better Auth Drizzle adapter */
export const authSchema = {
  user,
  session,
  account,
  verification,
};
