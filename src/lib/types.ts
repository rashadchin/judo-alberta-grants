export const LEVELS = ["Municipal", "Provincial", "Federal", "Foundation/Corporate"] as const;
export const FITS = ["Fit", "Possible", "Not eligible"] as const;
export const PURPOSES = ["Athletes", "Events", "Operations"] as const;
export const PRIMARY_STATUSES = ["Draft", "In-Progress", "Pending", "Sent"] as const;
export const STATUSES = [
  "Not Started",
  "Draft",
  "In-Progress",
  "Pending",
  "Sent",
  "Passed",
  "Rolling",
] as const;
export const ASSIGNEES = ["Caleb", "Finance", "Kayla", "Rashad"] as const;

export type Level = (typeof LEVELS)[number];
export type Fit = (typeof FITS)[number];
export type Purpose = (typeof PURPOSES)[number];
export type Status = (typeof STATUSES)[number];
export type Assignee = (typeof ASSIGNEES)[number];

export type GrantRecord = {
  id: string;
  program: string;
  funder: string;
  level: Level;
  amount: string;
  fit: Fit;
  fitNote: string;
  purposes: Purpose[];
  deadlineLabel: string;
  deadlineSort: string | null;
  deadlineConfirm: boolean;
  rolling: boolean;
  currentlyDue: boolean;
  previouslyApplied: boolean;
  outsideCatalog: boolean;
  pastCycle: string;
  portal: string;
  portalStatus: string;
  nextStep: string;
  defaultStatus: Status;
  link: string;
  details: string;
  flags: string[];
  recurringRenewal?: boolean;
  draftsOnFile?: string;
  declinedNote?: string;
};

export type WorkState = {
  grantId: string;
  status: Status;
  owner: string;
  notes: string;
  pdfDraftLink: string;
  updatedAt: string | null;
  updatedBy: string;
};

export type NeededItem = {
  id: string;
  grantId: string;
  text: string;
  assignee: string;
  done: boolean;
  seeded: boolean;
  updatedAt: string | null;
  updatedBy: string;
};

export type ChecklistItem = {
  id: string;
  text: string;
  checked: boolean;
  checkedBy: string;
  checkedAt: string | null;
};

export type ActivityItem = {
  id: number;
  grantId: string | null;
  kind: string;
  summary: string;
  actor: string;
  createdAt: string;
};

export type DeadlineInfo = {
  daysRemaining: number | null;
  countdownLabel: string;
  urgency: "overdue" | "soon" | "upcoming" | "later" | "rolling" | "none";
};

export type Viewer = {
  name: string;
  simulated: boolean;
};
