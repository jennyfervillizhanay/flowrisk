export type Preferences = {
  theme?: "dark" | "light" | "system";
  density?: "comfortable" | "compact";
  collapsed?: boolean;
  acknowledged?: string[];
  savedView?: Record<string, unknown>;
  notifications?: Record<string, boolean>;
};
export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  title: string;
  department: string;
  avatar: string | null;
  active: boolean;
  permissions: string[];
  preferences: Preferences;
};
export type Assessment = {
  id: string;
  kind: string;
  probability: number;
  impact: number;
  justification: string;
  evidence: string;
  controls: string[];
  evaluator: string;
  createdAt: string;
};
export type Project = { id: string; name: string; owner: string };
export type Asset = {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string;
  owner: string;
  criticality: number;
  status: string;
  projectId: string;
  project: Project;
  x: number;
  y: number;
};
export type Risk = {
  id: string;
  code: string;
  title: string;
  cause: string;
  event: string;
  consequence: string;
  category: string;
  owner: string;
  projectId: string;
  assetId: string | null;
  status: string;
  strategy: string;
  reviewAt: string;
  createdAt: string;
  version: number;
  project: Project;
  asset: Asset | null;
  assessments: Assessment[];
  controls: { controlId: string; riskId: string }[];
};
export type ControlAssessment = {
  id: string;
  result: string;
  design: string;
  criterion: string;
  evidence: string;
  observations: string;
  evaluator: string;
  createdAt: string;
};
export type Control = {
  id: string;
  code: string;
  name: string;
  objective: string;
  type: string;
  owner: string;
  procedure: string;
  frequency: string;
  status: string;
  reviewAt: string;
  assessments: ControlAssessment[];
  risks: { riskId: string }[];
};
export type Dependency = {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  description: string;
  criticality: number;
  owner: string;
  status: string;
};
export type Action = {
  id: string;
  riskId: string;
  title: string;
  owner: string;
  strategy: string;
  expectedResult: string;
  dueAt: string;
  cost: string | null;
  status: string;
  evidence: string;
  approvedBy: string | null;
  risk: { code: string; title: string };
};
export type Issue = {
  id: string;
  riskId: string;
  title: string;
  description: string;
  confirmedImpact: string;
  severity: string;
  owner: string;
  status: string;
  dueAt: string;
  resolution: string;
  createdAt: string;
  risk: { code: string; title: string };
};
export type Propagation = {
  affected: { id: string; distance: number; path: string[] }[];
  cycles: string[][];
  assumption: string;
};
export type Scenario = {
  id: string;
  name: string;
  hypothesis: string;
  assetId: string;
  probability: number;
  impact: number;
  creator: string;
  createdAt: string;
  result: {
    affected: Propagation["affected"];
    risks: {
      id: string;
      code: string;
      title: string;
      base: number | null;
      alternative: number;
    }[];
    limitations: string;
  };
};
export type Decision = {
  id: string;
  type: string;
  justification: string;
  participants: string;
  actor: string;
  createdAt: string;
  nextReview: string;
  risk: { code: string; title: string };
};
export type Report = {
  id: string;
  name: string;
  format: string;
  creator: string;
  createdAt: string;
};
export type Audit = {
  id: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  createdAt: string;
  before: unknown;
  after: unknown;
};
export type State = {
  alerts: {
    id: string;
    title: string;
    detail: string;
    severity: string;
    route: string;
    riskId?: string;
    type: string;
  }[];
  workspace: {
    id: string;
    name: string;
    config: {
      thresholds: { low: number; moderate: number; high: number };
      categories: string[];
      reviewDays: number;
    };
  };
  projects: Project[];
  risks: Risk[];
  assets: Asset[];
  dependencies: Dependency[];
  controls: Control[];
  actions: Action[];
  issues: Issue[];
  scenarios: Scenario[];
  decisions: Decision[];
  reports: Report[];
};
