import "./style.css";
import { supabase } from "./supabaseClient";

type ProjectType = "Staff Augmentation" | "Time & Materials" | "Fixed Time and Fixed Price";

interface Portfolio {
  id: number;
  name: string;
  client: string;
  clientManager: string | null;
  technicalClientManager: string | null;
}

type FundingType = "CAPEX" | "OPEX" | "CAPEX - OPEX";

type MethodologyType = "Scrum" | "Kanban" | "N/A";
type StatusColor = "Green" | "Amber" | "Red";

interface Project {
  id: number;
  name: string;
  type: ProjectType;
  portfolioId: number;
  sowEndDate: string | null; // YYYY-MM-DD (SOW active end date)
  funding: FundingType | null;
  sowLink: string | null;
  hubspotDeal: string | null;
  netsuiteProjectCode: string | null;
  currentSowAmount: number | null;
  techStack: string | null;
  methodology: MethodologyType | null;
  scopeTimeline: StatusColor | null;
  risks: StatusColor | null;
  capacityVsPlan: StatusColor | null;
  overallStatusDescription: string | null;
  deliveryHighlights: string | null;
  pathToGreen: string | null;
  risksSummary: string | null;
}

interface Resource {
  id: number;
  name: string;
  mercerRole: string;
  defaultRate: number;
  haloEmail: string | null;
}

interface ProjectTeamMember {
  id: number;
  projectId: number;
  employeeName: string;
  mercerRole: string;
  billable: "Yes" | "No";
  teamAllocationPct: number; // 0–100
  sowAllocationPct: number; // 0–100
  rate: number; // hourly or daily
  cost: number;
  assignmentStartDate: string | null; // YYYY-MM-DD
  assignmentEndDate: string | null; // YYYY-MM-DD
}

/** Forecast per team member per month (revenue and cost). Hours per month are computed, not stored. */
interface ForecastEntry {
  projectTeamMemberId: number;
  month: string; // 'YYYY-MM'
  revenue: number;
  cost: number;
}

/** Logged PTO per project (Supabase table `project_pto_logs` when configured). */
interface ProjectPtoLogEntry {
  id: number;
  projectId: number;
  projectTeamMemberId: number;
  employeeName: string;
  mercerRole: string;
  dateYmd: string;
  revenueImpact: boolean;
  loggedAt: string;
}

interface ProjectStakeholder {
  id: number;
  projectId: number;
  name: string;
  roleKey: string;
  email: string;
  team: string;
}

/** Stakeholder roles shown in Project details (label and storage key). */
const STAKEHOLDER_ROLES: { key: string; label: string }[] = [
  { key: "business_team", label: "Business Team" },
  { key: "technical_project_manager", label: "Technical Project Manager" },
  { key: "architect", label: "Architect" },
  { key: "product_owner", label: "Product Owner" },
  { key: "pod_lead", label: "POD Lead" },
  { key: "technical_client_manager", label: "Technical Client Manager" },
  { key: "client_manager", label: "Client Manager" },
  { key: "engineering_manager", label: "Engineering Manager" },
  { key: "squad_lead", label: "Squad Lead" },
  { key: "delivery_lead", label: "Delivery Lead" },
  { key: "technical_lead", label: "Technical Lead" },
  { key: "business_analyst", label: "Business Analyst" },
];

/** Tech stack options for multi-select (Stack Tecnológico). */
const TECH_STACK_OPTIONS: string[] = [
  "Python (AI/Data)",
  "TypeScript (Standard)",
  "Rust (Performance)",
  "Go (Microservicios)",
  "Next.js (Meta-framework)",
  "Astro (Islands Architecture)",
  "Tailwind CSS (Styling)",
  "Bun (JS Runtime)",
  "FastAPI (Python Backend)",
  "PostgreSQL + pgvector (Database)",
  "Pinecone / Weaviate (Vector DB)",
  "LangChain / LlamaIndex (AI Orchestration)",
  "Kubernetes + Helm (Cloud Native)",
  "Terraform / Pulumi (IaC)",
  "GitHub Actions (CI/CD)",
];

type ProjectDetailsTabKey = "details" | "team" | "financials" | "files" | "links";

type SectionKey =
  | "overview"
  | "admin-portfolios"
  | "admin-projects"
  | "admin-resources"
  | "portfolio-details"
  | "project-details"
  | "help-links";

let portfolios: Portfolio[] = [];
let projects: Project[] = [];
let resources: Resource[] = [];
let selectedPortfolioId: number | null = null;
let selectedProjectId: number | null = null;
let activeSection: SectionKey = "overview";
let settingsExpanded = true;
let expandedPortfolioIds = new Set<number>();
/** "last-year" | null (This Year) | 1–4 (Q1–Q4 of current year). Same semantics as portfolioOverviewQuarter. */
let activeProjectFinancialsPeriod: "last-year" | 1 | 2 | 3 | 4 | null = null;
let portfolioOverviewYear: number | null = null;
/** "last-year" | null (This Year) | 1–4 (Q1–Q4 of current year). */
let portfolioOverviewQuarter: "last-year" | 1 | 2 | 3 | 4 | null = null;
let activeProjectDetailsTab: ProjectDetailsTabKey = "details";
/** When true, project details card is editable; when false, read-only until user clicks Edit. */
let projectDetailsEditMode = false;
let portfolioProjectsPage = 0;
const STAKEHOLDERS_PAGE_SIZE = 10;
let stakeholdersPage = 0;
const TEAM_MEMBERS_PAGE_SIZE = 10;
let teamMembersPage = 0;
let linksSortKey: "name" | "url" = "name";
let linksSortDir: "asc" | "desc" = "asc";
let linksPage = 0;
const LINKS_PAGE_SIZE = 10;
let stakeholdersSortKey: "name" | "role" | "email" | "team" = "name";
let stakeholdersSortDir: "asc" | "desc" = "asc";
let teamMembersSortKey: "employeeName" | "mercerRole" | "billable" | "teamAllocation" | "sowAllocation" | "rate" | "cost" | "startDate" | "endDate" = "employeeName";
let teamMembersSortDir: "asc" | "desc" = "asc";
let resourcesSortKey: "name" | "mercerRole" | "haloEmail" | "defaultRate" = "name";
let resourcesSortDir: "asc" | "desc" = "asc";
let portfolioProjectsSortKey: "name" | "funding" | "revenue" | "cost" | "margin" | "roi" | "sow" | "sowEndDate" = "name";
let portfolioProjectsSortDir: "asc" | "desc" = "asc";
const PROJECTS_PAGE_SIZE = 10;
let projectPtoLogs: ProjectPtoLogEntry[] = [];
let nextProjectPtoLogId = 1;

let dashboardPortfoliosSortKey: "name" | "client" | "revenue" | "cost" | "margin" | "roi" | "projects" = "revenue";
let dashboardPortfoliosSortDir: "asc" | "desc" = "desc";
let dashboardPortfoliosPage = 0;
const DASHBOARD_PORTFOLIOS_PAGE_SIZE = 10;

interface UsefulLink {
  id: number;
  name: string;
  url: string;
}
let usefulLinks: UsefulLink[] = [];

interface ProjectLink {
  id: number;
  projectId: number;
  name: string;
  url: string;
}
let projectLinks: ProjectLink[] = [];

let portfolioIdCounter = 1;
let projectIdCounter = 1;
let teamMemberIdCounter = 1;
let resourceIdCounter = 1;

let projectTeamMembers: ProjectTeamMember[] = [];
let projectStakeholders: ProjectStakeholder[] = [];
/** Forecast data: key = `${projectTeamMemberId}_${month}` */
let forecastByMemberAndMonth: Map<string, { revenue: number; cost: number }> = new Map();

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Main container #app not found");
}

/**
 * Layout & Typography (DaisyUI docs):
 * - Layout: Tailwind CSS utility classes for layout, sizing, grids, spacing (flex, grid, gap, p-*, m-*).
 *   See: https://tailwindcss.com/docs (Flexbox, Grid, Box alignment, Spacing)
 * - Typography: @tailwindcss/typography plugin; use prose for HTML content blocks. Compatible with DaisyUI themes.
 */

/** Tailwind base classes for table elements (reusable across all tables). DaisyUI: table table-xs. */
const TABLE_BASE =
  "table table-xs table-zebra w-full border-collapse";
const THEAD_BASE = "bg-base-200";
const TH_BASE =
  "px-4 py-2.5 text-left border-b border-base-300 font-semibold text-[0.78rem]";
const TD_BASE = "px-4 py-2.5 border-b border-base-200 whitespace-nowrap";
const TR_BODY_BASE = "hover:bg-base-200/50";

/** Forecast table: sticky first column, column borders, zebra first-cell. DaisyUI: table table-xs. */
const FORECAST_TABLE_BASE =
  "min-w-[720px] table table-xs table-zebra w-full border-collapse " +
  "[&_th]:py-1.5 [&_th]:px-2 [&_td]:py-1.5 [&_td]:px-2 [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap " +
  "[&_thead]:bg-base-200 [&_thead]:border-b-2 [&_thead]:border-base-300 " +
  "[&_th:first-child]:sticky [&_th:first-child]:left-0 [&_th:first-child]:z-[2] [&_th:first-child]:bg-base-200 [&_th:first-child]:border-r [&_th:first-child]:border-base-300 [&_th:first-child]:min-w-[8rem] " +
  "[&_td:first-child]:sticky [&_td:first-child]:left-0 [&_td:first-child]:z-[2] [&_td:first-child]:border-r [&_td:first-child]:border-base-300 [&_td:first-child]:min-w-[8rem] " +
  "[&_tbody_td:first-child]:bg-base-100 [&_tbody_tr:nth-child(even)_td:first-child]:bg-base-200 [&_tbody_tr:hover_td:first-child]:bg-base-300 " +
  "[&_th:nth-child(2)]:border-l [&_th:nth-child(2)]:border-base-200 [&_th:nth-child(2)]:min-w-[7rem] [&_td:nth-child(2)]:border-l [&_td:nth-child(2)]:border-base-300 [&_td:nth-child(2)]:min-w-[7rem] " +
  "[&_th:nth-child(3)]:border-l [&_th:nth-child(3)]:border-base-200 [&_th:nth-child(3)]:min-w-[4.5rem] [&_td:nth-child(3)]:border-l [&_td:nth-child(3)]:border-base-300 [&_td:nth-child(3)]:min-w-[4.5rem] " +
  "[&_th:nth-child(4)]:border-l [&_th:nth-child(4)]:border-base-200 [&_th:nth-child(4)]:min-w-[5rem] [&_td:nth-child(4)]:border-l [&_td:nth-child(4)]:border-base-300 [&_td:nth-child(4)]:min-w-[5rem] " +
  "[&_th:nth-child(5)]:border-l [&_th:nth-child(5)]:border-base-200 [&_th:nth-child(5)]:min-w-[5rem] [&_td:nth-child(5)]:border-l [&_td:nth-child(5)]:border-base-300 [&_td:nth-child(5)]:min-w-[5rem] " +
  "[&_th:nth-child(6)]:border-l [&_th:nth-child(6)]:border-base-200 [&_th:nth-child(6)]:min-w-[3.5rem] [&_td:nth-child(6)]:border-l [&_td:nth-child(6)]:border-base-300 [&_td:nth-child(6)]:min-w-[3.5rem] " +
  "[&_th:nth-child(7)]:border-l [&_th:nth-child(7)]:border-r-2 [&_th:nth-child(7)]:border-base-300 [&_th:nth-child(7)]:min-w-[3.5rem] [&_td:nth-child(7)]:border-l [&_td:nth-child(7)]:border-base-300 [&_td:nth-child(7)]:min-w-[3.5rem]";
const FORECAST_SUMMARY_FIRST = "[&_tr.forecast-summary-row_td:first-child]:!bg-base-200";

/** Financials forecast table: clean slate palette, subtle borders, no zebra. */
const FORECAST_TABLE_FINANCIALS =
  "min-w-[720px] table table-xs w-full border-collapse " +
  "[&_th]:py-2 [&_th]:px-2.5 [&_td]:py-2 [&_td]:px-2.5 [&_th]:whitespace-nowrap [&_td]:whitespace-nowrap [&_th]:text-xs [&_td]:text-xs " +
  "[&_thead]:bg-slate-50 [&_thead]:border-b [&_thead]:border-slate-200 [&_thead_tr:first-child_th:nth-child(-n+7)]:border-l-0 [&_thead_tr:first-child_th:nth-child(-n+7)]:border-r-0 " +
  "[&_th:first-child]:min-w-[8rem] [&_th:first-child]:border-r [&_th:first-child]:border-slate-200 [&_td:first-child]:min-w-[8rem] [&_td:first-child]:border-r [&_td:first-child]:border-slate-200 " +
  "[&_th:nth-child(2)]:border-l [&_th:nth-child(2)]:border-slate-200 [&_th:nth-child(2)]:min-w-[7rem] [&_td:nth-child(2)]:border-l [&_td:nth-child(2)]:border-slate-200 [&_td:nth-child(2)]:min-w-[7rem] " +
  "[&_th:nth-child(3)]:border-l [&_th:nth-child(3)]:border-slate-200 [&_th:nth-child(3)]:min-w-[4.5rem] [&_td:nth-child(3)]:border-l [&_td:nth-child(3)]:border-slate-200 [&_td:nth-child(3)]:min-w-[4.5rem] " +
  "[&_th:nth-child(4)]:border-l [&_th:nth-child(4)]:border-slate-200 [&_th:nth-child(4)]:min-w-[5rem] [&_td:nth-child(4)]:border-l [&_td:nth-child(4)]:border-slate-200 [&_td:nth-child(4)]:min-w-[5rem] " +
  "[&_th:nth-child(5)]:border-l [&_th:nth-child(5)]:border-slate-200 [&_th:nth-child(5)]:min-w-[5rem] [&_td:nth-child(5)]:border-l [&_td:nth-child(5)]:border-slate-200 [&_td:nth-child(5)]:min-w-[5rem] " +
  "[&_th:nth-child(6)]:border-l [&_th:nth-child(6)]:border-slate-200 [&_th:nth-child(6)]:min-w-[3.5rem] [&_td:nth-child(6)]:border-l [&_td:nth-child(6)]:border-slate-200 [&_td:nth-child(6)]:min-w-[3.5rem] " +
  "[&_th:nth-child(7)]:border-l [&_th:nth-child(7)]:border-r [&_th:nth-child(7)]:border-slate-200 [&_th:nth-child(7)]:min-w-[3.5rem] [&_td:nth-child(7)]:border-l [&_td:nth-child(7)]:border-r [&_td:nth-child(7)]:border-slate-200 [&_td:nth-child(7)]:min-w-[3.5rem] " +
  "[&_tbody_tr:hover_td]:bg-slate-50/50 " +
  "[&_tbody_td]:border-b [&_tbody_td]:border-slate-100 [&_tbody_td]:text-slate-700 " +
  "[&_tr.forecast-summary-row_td:first-child]:!bg-slate-50 [&_tr.forecast-summary-row_td]:!bg-slate-50 [&_tr.forecast-total-row_td:first-child]:!bg-slate-100 [&_tr.forecast-total-row_td]:!bg-slate-100 ";

/** DaisyUI Button variants (reusable across all buttons). Rounded, soft aesthetic. */
const BTN_PRIMARY_SM = "btn btn-sm rounded-md font-medium bg-indigo-600 text-white border-0 hover:bg-indigo-700 focus:bg-indigo-700 transition-colors";
const BTN_GHOST_SM = "btn btn-ghost btn-sm rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-800 transition-colors";
const BTN_GHOST_XS_LINK = "btn btn-ghost btn-xs rounded-md p-0 m-0 min-h-0 h-auto text-[0.78rem] text-slate-600 hover:text-slate-800 hover:bg-slate-100 first:ml-0 ml-1 transition-colors";
const BTN_GHOST_XS_LINK_ERROR = "btn btn-ghost btn-xs rounded-md p-0 m-0 min-h-0 h-auto text-[0.78rem] text-error hover:bg-red-50 first:ml-0 ml-1 transition-colors";
const BTN_CIRCLE_GHOST = "btn btn-sm btn-circle btn-ghost rounded-full text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors";
/** Modal close (×) – no hover circle, only close action */
const BTN_MODAL_CLOSE = "btn btn-ghost btn-sm min-h-0 h-auto w-auto p-1 text-slate-500 hover:bg-transparent hover:border-transparent border-0 shadow-none";
const BTN_GHOST = "btn btn-ghost rounded-md text-slate-600 hover:bg-slate-100 transition-colors";
const BTN_OUTLINE_SM = "btn btn-sm rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-colors";
const BTN_ERROR = "btn btn-error rounded-md transition-colors";
const BTN_PRIMARY = "btn rounded-md font-medium bg-indigo-600 text-white border-0 hover:bg-indigo-700 focus:bg-indigo-700 transition-colors";

/** DaisyUI form controls. */
const INPUT_BASE = "input input-bordered input-sm w-full";
/** DaisyUI "Text input with text label inside": use <label class="..."> with span (label) + input.grow */
const INPUT_WITH_LABEL_INSIDE = "input input-bordered input-sm w-full flex items-center gap-2";
const INPUT_GROW = "grow";
const TEXTAREA_BASE = "textarea textarea-bordered textarea-sm w-full min-h-[80px]";
const FORM_GROUP = "form-control";

/** Typography: prose for content blocks (DaisyUI-compatible with themes). */
const PROSE_CONTENT = "prose prose-sm max-w-none";
const SELECT_BASE = "select select-bordered select-sm";

/** Escape HTML for safe use in innerHTML. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Turn plain-text description into HTML paragraphs for prose styling. */
function descriptionToProseHtml(description: string | null): string {
  if (!description || !description.trim()) return "<p class=\"text-slate-500\">No description.</p>";
  const paragraphs = description.trim().split(/\n+/).filter((p) => p.length > 0);
  return paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
}

/** Shared currency formatter for tables and cards (used by Resources, Project/Portfolio Financials). */
function formatCurrency(n: number): string {
  if (n == null || Number.isNaN(n)) return "$0.00";
  const formatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return "$" + formatter.format(Number(n));
}

/** Parse a currency-style or plain numeric string (e.g. "$1,234.56" or "100") for form submit. */
function parseCurrencyInputToNumber(s: string): number {
  const cleaned = String(s).replace(/[$,\s]/g, "").trim();
  if (cleaned === "") return 0;
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Working hours per month for revenue/cost forecast: 8h × weekdays, excluding fixed holidays.
 * Jan 2026 has 22 Mon–Fri calendar days (22×8 = 176); we exclude New Year’s Day when it is a weekday → 21×8 = 168.
 * Dec 25 is excluded the same way when it falls on a weekday.
 */
/** True if the member's assignment overlaps the calendar month YYYY-MM (same rules as forecast). */
function isTeamMemberActiveInMonth(member: ProjectTeamMember, monthStr: string): boolean {
  const start = member.assignmentStartDate?.slice(0, 7) ?? null;
  const end = member.assignmentEndDate?.slice(0, 7) ?? null;
  if (!start && !end) return true;
  if (start && monthStr < start) return false;
  if (end && monthStr > end) return false;
  return true;
}

/** Local calendar date as YYYY-MM-DD (for assignment bounds vs “today”). */
function getTodayYMDLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${da}`;
}

/** Inclusive YYYY-MM-DD list from `fromYmd` through `toYmd` (local calendar). Empty if invalid or from > to. */
function enumerateDaysYmdInclusive(fromYmd: string, toYmd: string): string[] {
  if (!fromYmd || !toYmd || fromYmd > toYmd) return [];
  const partsF = fromYmd.split("-").map(Number);
  const partsT = toYmd.split("-").map(Number);
  if (partsF.length !== 3 || partsT.length !== 3) return [];
  const cur = new Date(partsF[0], partsF[1] - 1, partsF[2]);
  const end = new Date(partsT[0], partsT[1] - 1, partsT[2]);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) return [];
  const out: string[] = [];
  for (let d = new Date(cur.getTime()); d <= end; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    out.push(`${y}-${mo}-${da}`);
  }
  return out;
}

/** Local calendar: Mon–Fri only (getDay 1–5). */
function isWeekdayYmd(dateYmd: string): boolean {
  const parts = dateYmd.split("-").map(Number);
  if (parts.length !== 3) return false;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(d.getTime())) return false;
  const dow = d.getDay();
  return dow >= 1 && dow <= 5;
}

function filterWeekdaysYmd(ymdList: string[]): string[] {
  return ymdList.filter(isWeekdayYmd);
}

/** At most one PTO per project team member per calendar day. */
function hasPtoForMemberOnDay(projectId: number, projectTeamMemberId: number, dateYmd: string): boolean {
  return projectPtoLogs.some(
    (e) => e.projectId === projectId && e.projectTeamMemberId === projectTeamMemberId && e.dateYmd === dateYmd,
  );
}

function getForecastWorkingHoursForMonth(monthStr: string): number {
  const parts = monthStr.trim().split("-");
  const year = Number(parts[0]);
  const monthNum = Number(parts[1]);
  if (!Number.isFinite(year) || !Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) {
    return 0;
  }
  const monthIndex = monthNum - 1;
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  let weekdays = 0;
  for (let day = 1; day <= lastDay; day++) {
    const dow = new Date(year, monthIndex, day).getDay();
    if (dow < 1 || dow > 5) continue;
    if (monthNum === 1 && day === 1) continue;
    if (monthNum === 12 && day === 25) continue;
    weekdays++;
  }
  return 8 * weekdays;
}

/** One logged PTO day maps to this many nominal work hours before allocation scaling (forecast Rev/Cost). */
const PTO_DAY_FULL_TIME_HOURS = 8;

/** True if YYYY-MM-DD falls within the member’s assignment dates (inclusive), if set. */
function isDateYmdInAssignmentBounds(member: ProjectTeamMember, dateYmd: string): boolean {
  const start = member.assignmentStartDate;
  const end = member.assignmentEndDate;
  if (start && dateYmd < start) return false;
  if (end && dateYmd > end) return false;
  return true;
}

/** Stable `<select>` value for Log PTO (one option per name+role on the project). */
function encodePtoEmployeePickerValue(employeeName: string, mercerRole: string): string {
  return encodeURIComponent(JSON.stringify({ n: employeeName.trim(), r: mercerRole.trim() }));
}

function decodePtoEmployeePickerValue(value: string): { n: string; r: string } | null {
  try {
    const raw = decodeURIComponent(value);
    const o = JSON.parse(raw) as { n?: unknown; r?: unknown };
    if (typeof o.n !== "string" || typeof o.r !== "string") return null;
    return { n: o.n, r: o.r };
  } catch {
    return null;
  }
}

/** Inclusive span length (days) of assignment for tie-breaking when several rows match the same day. Open ends count as a large window. */
function assignmentSpanDaysForPtoTieBreak(m: ProjectTeamMember): number {
  const s = m.assignmentStartDate?.slice(0, 10) ?? null;
  const e = m.assignmentEndDate?.slice(0, 10) ?? null;
  if (s && e) {
    const t0 = new Date(s + "T12:00:00").getTime();
    const t1 = new Date(e + "T12:00:00").getTime();
    if (!Number.isNaN(t0) && !Number.isNaN(t1) && t1 >= t0) {
      return Math.floor((t1 - t0) / (24 * 3600 * 1000)) + 1;
    }
  }
  return 365 * 50;
}

/**
 * Which `project_team_members` row applies for this person on this calendar day (by assignment bounds).
 * If several rows match (overlap), picks the narrowest assignment window, then lowest id.
 */
function resolveProjectTeamMemberForPtoDay(
  projectId: number,
  employeeName: string,
  mercerRole: string,
  dateYmd: string,
  projectMembers: ProjectTeamMember[],
): ProjectTeamMember | null {
  const n = employeeName.trim();
  const r = mercerRole.trim();
  const candidates = projectMembers.filter(
    (m) =>
      m.projectId === projectId &&
      (m.employeeName ?? "").trim() === n &&
      (m.mercerRole ?? "").trim() === r &&
      isDateYmdInAssignmentBounds(m, dateYmd),
  );
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0]!;
  const sorted = [...candidates].sort((a, b) => {
    const da = assignmentSpanDaysForPtoTieBreak(a);
    const db = assignmentSpanDaysForPtoTieBreak(b);
    if (da !== db) return da - db;
    return a.id - b.id;
  });
  return sorted[0]!;
}

/**
 * Dollar amounts to subtract from monthly forecast for this assignment: each PTO weekday uses
 * {@link PTO_DAY_FULL_TIME_HOURS}h × allocation — SOW % × rate for rev (only if revenue impacted),
 * team % × cost for cost (always).
 * Uses the team-member row tied to the PTO log (`project_team_member_id`); no per-day assignment
 * filter so historical rows (rate/allocation) stay consistent with stored IDs.
 */
function getProjectPtoForecastDeductions(member: ProjectTeamMember, monthStr: string): { rev: number; cost: number } {
  let revDed = 0;
  let costDed = 0;
  const sowPct = member.sowAllocationPct / 100;
  const teamPct = member.teamAllocationPct / 100;
  const mid = Number(member.id);
  const pid = Number(member.projectId);
  for (const e of projectPtoLogs) {
    if (Number(e.projectId) !== pid || Number(e.projectTeamMemberId) !== mid) continue;
    if (e.dateYmd.slice(0, 7) !== monthStr) continue;
    const ptoRevHours = PTO_DAY_FULL_TIME_HOURS * sowPct;
    const ptoCostHours = PTO_DAY_FULL_TIME_HOURS * teamPct;
    costDed += ptoCostHours * member.cost;
    if (e.revenueImpact) {
      revDed += ptoRevHours * member.rate;
    }
  }
  return { rev: revDed, cost: costDed };
}

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.text) el.textContent = options.text;
  return el;
}

/** Modal overlay z-index: 0 = base, 1 = above base (e.g. PTO Report), 2 = above level 1 (e.g. confirm on Report). */
function createModalOverlay(level: 0 | 1 | 2 = 0): HTMLDivElement {
  const overlay = document.createElement("div");
  const z = level === 2 ? "z-[10001]" : level === 1 ? "z-[10000]" : "z-[9999]";
  overlay.className = "fixed inset-0 flex items-center justify-center p-4 bg-black/50 " + z;
  return overlay;
}

/** Modal box (content panel) - Tailwind + DaisyUI only. */
function createModalBox(extraClass = "", maxWidthClass = "max-w-md"): HTMLDivElement {
  const modal = document.createElement("div");
  modal.className =
    `relative z-10 w-full ${maxWidthClass} rounded-xl border border-slate-200 bg-white p-6 shadow-xl ${extraClass}`.trim();
  return modal;
}

/** Sort icon for table headers (neutral / asc / desc). */
function makeTableSortIcon(isActive: boolean, direction: "asc" | "desc"): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "w-3 h-3 shrink-0 text-slate-500");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  if (!isActive) {
    svg.innerHTML = '<line x1="6" y1="8" x2="18" y2="8"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="16" x2="18" y2="16"/>';
  } else if (direction === "asc") {
    svg.innerHTML = '<path d="M12 5v14M7 10l5-5 5 5"/>';
  } else {
    svg.innerHTML = '<path d="M12 19V5M7 14l5 5 5-5"/>';
  }
  return svg;
}

/** Opens a confirmation modal; returns a Promise that resolves to true if user confirms, false if cancelled. */
function openConfirmModal(options: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  /** When true, overlay stacks above PTO Report (z above level 1). */
  stacked?: boolean;
}): Promise<boolean> {
  const { title, message, confirmLabel = "Confirm", danger = true, stacked = false } = options;
  return new Promise((resolve) => {
    const overlay = createModalOverlay(stacked ? 2 : 0);
    const modal = createModalBox(danger ? "border-2 border-error/30" : "");
    modal.addEventListener("click", (e) => e.stopPropagation());
    const header = createElement("div", {
      className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3",
    });
    const titleEl = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: title,
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    modal.appendChild(header);
    const body = createElement("div", { className: "mb-1" });
    const messageEl = createElement("p", {
      className: "m-0 text-xs text-slate-500",
      text: message,
    });
    body.appendChild(messageEl);
    const actions = createElement("div", {
      className: "flex gap-2 justify-end pt-3 border-t border-slate-100 mt-4",
    });
    const cancelBtn = createElement("button", {
      className: BTN_OUTLINE_SM + " min-h-8",
      text: "Cancel",
    }) as HTMLButtonElement;
    cancelBtn.type = "button";
    const confirmBtn = createElement("button", {
      className: danger
        ? "btn btn-sm rounded-md min-h-8 transition-colors bg-red-600 text-white border-0 hover:bg-red-700 focus:bg-red-700"
        : BTN_PRIMARY_SM,
      text: confirmLabel,
    }) as HTMLButtonElement;
    confirmBtn.type = "button";
    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    body.appendChild(actions);
    modal.appendChild(body);
    overlay.appendChild(modal);

    function closeModal(result: boolean) {
      overlay.remove();
      resolve(result);
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal(false);
    });
    closeBtn.addEventListener("click", () => closeModal(false));
    cancelBtn.addEventListener("click", () => closeModal(false));
    confirmBtn.addEventListener("click", () => closeModal(true));

    document.body.appendChild(overlay);
    cancelBtn.focus();
  });
}

/** Yes / No question; resolves `true` for Yes, `false` for No or dismiss. */
function openYesNoModal(options: {
  title: string;
  message: string;
  yesLabel?: string;
  noLabel?: string;
  stacked?: boolean;
}): Promise<boolean> {
  const { title, message, yesLabel = "Yes", noLabel = "No", stacked = false } = options;
  return new Promise((resolve) => {
    const overlay = createModalOverlay(stacked ? 1 : 0);
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());
    const header = createElement("div", {
      className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3",
    });
    const titleEl = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: title,
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    modal.appendChild(header);
    const body = createElement("div", { className: "mb-1" });
    body.appendChild(
      createElement("p", {
        className: "m-0 text-xs text-slate-500",
        text: message,
      }),
    );
    const actions = createElement("div", {
      className: "flex gap-2 justify-end pt-3 border-t border-slate-100 mt-4",
    });
    const noBtn = createElement("button", {
      className: BTN_OUTLINE_SM + " min-h-8",
      text: noLabel,
    }) as HTMLButtonElement;
    noBtn.type = "button";
    const yesBtn = createElement("button", {
      className: BTN_PRIMARY_SM + " min-h-8",
      text: yesLabel,
    }) as HTMLButtonElement;
    yesBtn.type = "button";
    actions.appendChild(noBtn);
    actions.appendChild(yesBtn);
    body.appendChild(actions);
    modal.appendChild(body);
    overlay.appendChild(modal);

    function closeModal(result: boolean) {
      overlay.remove();
      resolve(result);
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal(false);
    });
    closeBtn.addEventListener("click", () => closeModal(false));
    noBtn.addEventListener("click", () => closeModal(false));
    yesBtn.addEventListener("click", () => closeModal(true));

    document.body.appendChild(overlay);
    noBtn.focus();
  });
}

/** Single-action message modal (same look as other dialogs; use instead of `alert`). */
function openInfoModal(options: {
  title: string;
  message: string;
  okLabel?: string;
  stacked?: boolean;
}): Promise<void> {
  const { title, message, okLabel = "OK", stacked = false } = options;
  return new Promise((resolve) => {
    const overlay = createModalOverlay(stacked ? 1 : 0);
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());
    const header = createElement("div", {
      className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3",
    });
    const titleEl = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: title,
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    modal.appendChild(header);
    const body = createElement("div", { className: "mb-1" });
    body.appendChild(
      createElement("p", {
        className: "m-0 text-xs text-slate-500 leading-relaxed",
        text: message,
      }),
    );
    const actions = createElement("div", {
      className: "flex gap-2 justify-end pt-3 border-t border-slate-100 mt-4",
    });
    const okBtn = createElement("button", {
      className: BTN_PRIMARY_SM + " min-h-8",
      text: okLabel,
    }) as HTMLButtonElement;
    okBtn.type = "button";
    actions.appendChild(okBtn);
    body.appendChild(actions);
    modal.appendChild(body);
    overlay.appendChild(modal);

    function closeModal(): void {
      overlay.remove();
      resolve();
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });
    closeBtn.addEventListener("click", closeModal);
    okBtn.addEventListener("click", closeModal);

    document.body.appendChild(overlay);
    okBtn.focus();
  });
}

function render() {
  app.innerHTML = "";

  const shell = createElement("div", {
    className: "flex flex-col min-h-screen w-full bg-base-100 md:flex-row text-slate-600",
  });
  const sidebar = renderSidebar();
  const mainArea = renderMainArea();

  shell.appendChild(sidebar);
  shell.appendChild(mainArea);

  app.appendChild(shell);

  // On first render with empty state, try to load from Supabase
  if (supabase && portfolios.length === 0 && projects.length === 0) {
    void hydrateFromSupabase();
  }
}

async function hydrateFromSupabase() {
  if (!supabase) return;
  const [portfoliosResult, { data: teamData }, { data: resourcesData }] = await Promise.all([
    supabase.from("portfolios").select("id, name, client, client_manager, technical_client_manager").order("id", { ascending: true }),
    supabase
      .from("project_team_members")
      .select(
        "id, project_id, employee_name, mercer_role, billable, team_allocation_pct, sow_allocation_pct, rate, cost, assignment_start_date, assignment_end_date",
      )
      .order("id", { ascending: true }),
    supabase
      .from("resources")
      .select("id, name, mercer_role, default_rate, halo_email")
      .order("id", { ascending: true }),
  ]);

  let portfoliosData = portfoliosResult.data;
  if (portfoliosResult.error) {
    const fallback = await supabase.from("portfolios").select("id, name, client").order("id", { ascending: true });
    portfoliosData = fallback.data;
  }
  type PortfolioRow = { id: number; name: string; client: string; client_manager?: string | null; technical_client_manager?: string | null };
  portfolios =
    portfoliosData?.map((row: PortfolioRow) => ({
      id: row.id,
      name: row.name,
      client: row.client,
      clientManager: row.client_manager ?? null,
      technicalClientManager: row.technical_client_manager ?? null,
    })) ?? [];

  // Load projects: try with extra columns first; if they don't exist yet, load without them
  let projectsData:
    | {
        id: number;
        name: string;
        type: string;
        portfolio_id: number;
        sow_end_date?: string | null;
        funding?: string | null;
      }[]
    | null = null;
  const withDesc = await supabase
    .from("projects")
    .select("id, name, type, portfolio_id, sow_end_date, funding, sow_link, hubspot_deal, netsuite_project_code, current_sow_amount, tech_stack, methodology, scope_timeline, risks, capacity_vs_plan, overall_status_description, delivery_highlights, path_to_green, risks_summary")
    .order("id", { ascending: true });
  if (withDesc.error) {
    const withoutDesc = await supabase
      .from("projects")
      .select("id, name, type, portfolio_id")
      .order("id", { ascending: true });
    projectsData = withoutDesc.data;
  } else {
    projectsData = withDesc.data;
  }
  type ProjectRow = {
    id: number; name: string; type: string; portfolio_id: number;
    sow_end_date?: string | null; funding?: string | null; sow_link?: string | null;
    hubspot_deal?: string | null; netsuite_project_code?: string | null; current_sow_amount?: number | null;
    tech_stack?: string | null; methodology?: string | null; scope_timeline?: string | null; risks?: string | null; capacity_vs_plan?: string | null;
    overall_status_description?: string | null; delivery_highlights?: string | null; path_to_green?: string | null; risks_summary?: string | null;
  };
  const toMethodology = (v: string | null | undefined): MethodologyType | null =>
    (v === "Scrum" || v === "Kanban" || v === "N/A" ? v : null);
  const toStatusColor = (v: string | null | undefined): StatusColor | null =>
    (v === "Green" || v === "Amber" || v === "Red" ? v : null);
  projects =
    projectsData?.map((row: ProjectRow) => ({
      id: row.id,
      name: row.name,
      type: row.type as ProjectType,
      portfolioId: row.portfolio_id,
      sowEndDate: (row.sow_end_date ?? null) as string | null,
      funding: (row.funding === "CAPEX" || row.funding === "OPEX" || row.funding === "CAPEX - OPEX" ? row.funding : null) as FundingType | null,
      sowLink: row.sow_link ?? null,
      hubspotDeal: row.hubspot_deal ?? null,
      netsuiteProjectCode: row.netsuite_project_code ?? null,
      currentSowAmount: row.current_sow_amount != null ? Number(row.current_sow_amount) : null,
      techStack: row.tech_stack ?? null,
      methodology: toMethodology(row.methodology),
      scopeTimeline: toStatusColor(row.scope_timeline),
      risks: toStatusColor(row.risks),
      capacityVsPlan: toStatusColor(row.capacity_vs_plan),
      overallStatusDescription: row.overall_status_description ?? null,
      deliveryHighlights: row.delivery_highlights ?? null,
      pathToGreen: row.path_to_green ?? null,
      risksSummary: row.risks_summary ?? null,
    })) ?? [];

  projectTeamMembers =
    teamData?.map((row: { id: number; project_id: number; employee_name: string; mercer_role: string; billable: string; team_allocation_pct: number; sow_allocation_pct: number; rate: number; cost: number | null; assignment_start_date?: string | null; assignment_end_date?: string | null }) => {
      const startRaw = row.assignment_start_date;
      const endRaw = row.assignment_end_date;
      const toDateOnly = (v: string | null | undefined) =>
        v == null ? null : String(v).slice(0, 10);
      return {
        id: row.id,
        projectId: row.project_id,
        employeeName: row.employee_name,
        mercerRole: row.mercer_role,
        billable: row.billable as "Yes" | "No",
        teamAllocationPct: row.team_allocation_pct,
        sowAllocationPct: row.sow_allocation_pct,
        rate: row.rate,
        cost: row.cost ?? 0,
        assignmentStartDate: toDateOnly(startRaw),
        assignmentEndDate: toDateOnly(endRaw),
      };
    }) ?? [];

  resources =
    resourcesData?.map((row) => ({
      id: row.id,
      name: row.name,
      mercerRole: row.mercer_role,
      defaultRate: row.default_rate,
      haloEmail: row.halo_email ?? null,
    })) ?? [];

  try {
    const { data: stakeholdersData } = await supabase
      .from("project_stakeholders")
      .select("id, project_id, name, role_key, email, team")
      .order("id", { ascending: true });
    projectStakeholders =
      (stakeholdersData as { id: number; project_id: number; name: string | null; role_key: string | null; email: string | null; team?: string | null }[] | null)?.map(
        (row) => ({
          id: row.id,
          projectId: row.project_id,
          name: row.name ?? "",
          roleKey: row.role_key ?? "",
          email: row.email ?? "",
          team: row.team ?? "",
        }),
      ) ?? [];
  } catch {
    projectStakeholders = [];
  }

  try {
    const { data: linksData } = await supabase
      .from("project_links")
      .select("id, project_id, name, url")
      .order("id", { ascending: true });
    projectLinks =
      (linksData as { id: number; project_id: number; name: string | null; url: string }[] | null)?.map((row) => ({
        id: Number(row.id),
        projectId: Number(row.project_id),
        name: row.name ?? "",
        url: row.url ?? "",
      })) ?? [];
  } catch {
    projectLinks = [];
  }

  try {
    const { data: usefulLinksData } = await supabase
      .from("useful_links")
      .select("id, name, url")
      .order("id", { ascending: true });
    usefulLinks =
      (usefulLinksData as { id: number; name: string | null; url: string }[] | null)?.map((row) => ({
        id: Number(row.id),
        name: row.name ?? "",
        url: row.url ?? "",
      })) ?? [];
  } catch {
    usefulLinks = [];
  }

  forecastByMemberAndMonth = new Map();
  try {
    const { data: forecastData, error: forecastError } = await supabase
      .from("project_team_member_forecast")
      .select("project_team_member_id, month, revenue, cost");
    if (!forecastError && forecastData && Array.isArray(forecastData)) {
      forecastData.forEach((row: { project_team_member_id: number; month: string; revenue: number; cost: number }) => {
        const key = `${row.project_team_member_id}_${row.month}`;
        forecastByMemberAndMonth.set(key, {
          revenue: Number(row.revenue) || 0,
          cost: Number(row.cost) || 0,
        });
      });
    }
    // If table does not exist (404/42P01), forecast stays empty; create the forecast table in Supabase if needed
  } catch {
    // Table may not exist yet
  }

  projectPtoLogs = [];
  nextProjectPtoLogId = 1;
  try {
    const { data: ptoRows, error: ptoError } = await supabase
      .from("project_pto_logs")
      .select(
        "id, project_id, project_team_member_id, employee_name, mercer_role, pto_date, revenue_impact, logged_at",
      )
      .order("id", { ascending: true });
    if (!ptoError && ptoRows && Array.isArray(ptoRows)) {
      type PtoRow = {
        id: number;
        project_id: number;
        project_team_member_id: number;
        employee_name: string | null;
        mercer_role: string | null;
        pto_date: string;
        revenue_impact: boolean | null;
        logged_at: string | null;
      };
      projectPtoLogs = (ptoRows as PtoRow[]).map((row) => ({
        id: Number(row.id),
        projectId: Number(row.project_id),
        projectTeamMemberId: Number(row.project_team_member_id),
        employeeName: row.employee_name ?? "",
        mercerRole: row.mercer_role ?? "",
        dateYmd: String(row.pto_date).slice(0, 10),
        revenueImpact: row.revenue_impact === true || row.revenue_impact === "t" || String(row.revenue_impact) === "true",
        loggedAt: row.logged_at ?? new Date().toISOString(),
      }));
      nextProjectPtoLogId = projectPtoLogs.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    }
  } catch {
    projectPtoLogs = [];
    nextProjectPtoLogId = 1;
  }

  portfolioIdCounter = portfolios.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  projectIdCounter = projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
  teamMemberIdCounter = projectTeamMembers.reduce((max, m) => Math.max(max, m.id), 0) + 1;
  resourceIdCounter = resources.reduce((max, r) => Math.max(max, r.id), 0) + 1;

  if (portfolios.length > 0) {
    if (selectedPortfolioId == null) selectedPortfolioId = portfolios[0].id;
    activeSection = "overview";
  }

  app.innerHTML = "";
  const shell = createElement("div", {
    className: "flex flex-col min-h-screen w-full bg-base-100 md:flex-row text-slate-600",
  });
  const sidebar = renderSidebar();
  const mainArea = renderMainArea();
  shell.appendChild(sidebar);
  shell.appendChild(mainArea);
  app.appendChild(shell);
}

function renderSidebar(): HTMLElement {
  /* Sidebar: white background. Logo block matches top bar height (h-14). */
  const sidebar = createElement("aside", {
    className:
      "w-full shrink-0 bg-slate-50 flex flex-col border-b border-slate-200 md:w-[310px] md:border-b-0 md:border-r border-slate-200",
  });

  const logo = createElement("div", {
    className:
      "h-14 shrink-0 flex items-center gap-2 px-4 md:px-5 border-b border-slate-200 cursor-pointer",
  });
  const svgNS = "http://www.w3.org/2000/svg";
  const logoMark = document.createElementNS(svgNS, "svg");
  logoMark.setAttribute("viewBox", "0 0 24 24");
  logoMark.setAttribute("class", "w-6 h-6 shrink-0 text-slate-600");
  logoMark.setAttribute("fill", "none");
  logoMark.setAttribute("stroke", "currentColor");
  logoMark.setAttribute("stroke-width", "2");
  logoMark.setAttribute("stroke-linecap", "round");
  logoMark.setAttribute("stroke-linejoin", "round");
  logoMark.setAttribute("aria-hidden", "true");
  const compassPath = document.createElementNS(svgNS, "path");
  compassPath.setAttribute(
    "d",
    "m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z",
  );
  const compassCircle = document.createElementNS(svgNS, "circle");
  compassCircle.setAttribute("cx", "12");
  compassCircle.setAttribute("cy", "12");
  compassCircle.setAttribute("r", "10");
  logoMark.appendChild(compassPath);
  logoMark.appendChild(compassCircle);
  logo.appendChild(logoMark);
  const logoText = createElement("div", {
    className: "text-sm font-bold text-slate-700 tracking-tight leading-none truncate",
    text: "Delivery Compass",
  });
  logo.appendChild(logoText);

  const nav = createElement("nav", {
    className:
      "flex-1 pt-3 px-3 overflow-auto menu-wrapper " +
      "[&_.menu-active]:bg-indigo-50 [&_.menu-active]:text-indigo-600 [&_.menu-active]:font-medium " +
      "[&_a]:text-slate-600 [&_a:hover]:bg-slate-200 [&_a:hover]:text-slate-800 " +
      "[&_summary]:text-slate-600 [&_summary:hover]:bg-slate-200 [&_summary:hover]:text-slate-800 " +
      "[&_summary]:rounded-none [&_a]:rounded-none",
  });

  type SidebarIconKind = "dashboard" | "portfolios" | "projects" | "resources" | "links";
  function createSidebarIcon(kind: SidebarIconKind): HTMLElement {
    const span = document.createElement("span");
    span.className = "inline-flex items-center justify-center mr-2 text-inherit";
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 20 20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "w-4 h-4 shrink-0 stroke-current fill-none [stroke-width:1.4] stroke-linecap-round stroke-linejoin-round");
    if (kind === "dashboard") {
      /* Lucide gauge — https://lucide.dev/icons/gauge (ISC) */
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "class",
        "w-4 h-4 shrink-0 stroke-current fill-none [stroke-width:2] stroke-linecap-round stroke-linejoin-round",
      );
      const g1 = document.createElementNS(svgNS, "path");
      g1.setAttribute("d", "m12 14 4-4");
      const g2 = document.createElementNS(svgNS, "path");
      g2.setAttribute("d", "M3.34 19a10 10 0 1 1 17.32 0");
      svg.appendChild(g1);
      svg.appendChild(g2);
    } else if (kind === "portfolios") {
      /* Lucide briefcase-business — https://lucide.dev/icons/briefcase-business (ISC) */
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "class",
        "w-4 h-4 shrink-0 stroke-current fill-none [stroke-width:2] stroke-linecap-round stroke-linejoin-round",
      );
      const bb1 = document.createElementNS(svgNS, "path");
      bb1.setAttribute("d", "M12 12h.01");
      const bb2 = document.createElementNS(svgNS, "path");
      bb2.setAttribute("d", "M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2");
      const bb3 = document.createElementNS(svgNS, "path");
      bb3.setAttribute("d", "M22 13a18.15 18.15 0 0 1-20 0");
      const bbRect = document.createElementNS(svgNS, "rect");
      bbRect.setAttribute("width", "20");
      bbRect.setAttribute("height", "14");
      bbRect.setAttribute("x", "2");
      bbRect.setAttribute("y", "6");
      bbRect.setAttribute("rx", "2");
      bbRect.setAttribute("fill", "none");
      svg.appendChild(bb1);
      svg.appendChild(bb2);
      svg.appendChild(bb3);
      svg.appendChild(bbRect);
    } else if (kind === "projects") {
      /* Lucide folder-code — https://lucide.dev/icons/folder-code (ISC) */
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "class",
        "w-4 h-4 shrink-0 stroke-current fill-none [stroke-width:2] stroke-linecap-round stroke-linejoin-round",
      );
      const fc1 = document.createElementNS(svgNS, "path");
      fc1.setAttribute("d", "M10 10.5 8 13l2 2.5");
      const fc2 = document.createElementNS(svgNS, "path");
      fc2.setAttribute("d", "m14 10.5 2 2.5-2 2.5");
      const fc3 = document.createElementNS(svgNS, "path");
      fc3.setAttribute(
        "d",
        "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z",
      );
      svg.appendChild(fc1);
      svg.appendChild(fc2);
      svg.appendChild(fc3);
    } else if (kind === "resources") {
      const c = document.createElementNS(svgNS, "circle");
      c.setAttribute("cx", "10");
      c.setAttribute("cy", "7");
      c.setAttribute("r", "3");
      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", "M4.5 15.5a5.5 5.5 0 0 1 11 0");
      svg.appendChild(c);
      svg.appendChild(p);
    } else if (kind === "links") {
      /* Lucide link-2 — https://lucide.dev/icons/link-2 (ISC) */
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute(
        "class",
        "w-4 h-4 shrink-0 stroke-current fill-none [stroke-width:2] stroke-linecap-round stroke-linejoin-round",
      );
      const linkP1 = document.createElementNS(svgNS, "path");
      linkP1.setAttribute("d", "M9 17H7A5 5 0 0 1 7 7h2");
      const linkP2 = document.createElementNS(svgNS, "path");
      linkP2.setAttribute("d", "M15 7h2a5 5 0 1 1 0 10h-2");
      const linkLine = document.createElementNS(svgNS, "line");
      linkLine.setAttribute("x1", "8");
      linkLine.setAttribute("x2", "16");
      linkLine.setAttribute("y1", "12");
      linkLine.setAttribute("y2", "12");
      svg.appendChild(linkP1);
      svg.appendChild(linkP2);
      svg.appendChild(linkLine);
    }
    span.appendChild(svg);
    return span;
  }

  const menu = document.createElement("ul");
  menu.className =
    "menu menu-vertical w-full p-0 gap-0.5 rounded-none bg-transparent min-h-0";

  // Dashboard (misma sangría izquierda que filas de portfolio: branch + icono + texto)
  const dashLi = document.createElement("li");
  const dashLink = document.createElement("a");
  dashLink.href = "#";
  dashLink.className =
    "flex items-center gap-2 " + (activeSection === "overview" ? "menu-active" : "");
  const dashBranch = createElement("span", {
    className: "w-3 h-px bg-slate-200 shrink-0",
  });
  dashLink.appendChild(dashBranch);
  dashLink.appendChild(createSidebarIcon("dashboard"));
  dashLink.appendChild(document.createTextNode("Dashboard"));
  dashLink.addEventListener("click", (e) => {
    e.preventDefault();
    activeSection = "overview";
    selectedPortfolioId = portfolios[0]?.id ?? null;
    selectedProjectId = null;
    render();
  });
  dashLi.appendChild(dashLink);
  menu.appendChild(dashLi);

  // Portfolios (collapsible submenus)
  if (portfolios.length > 0) {
    const portTitleLi = document.createElement("li");
    portTitleLi.className = "menu-title pt-3 text-slate-500 text-[0.65rem] font-semibold tracking-widest uppercase";
    portTitleLi.textContent = "Portfolios";
    menu.appendChild(portTitleLi);
  }

  portfolios.forEach((portfolio) => {
    const expanded = expandedPortfolioIds.has(portfolio.id);
    const li = document.createElement("li");

    const header = document.createElement("a");
    header.href = "#";
    header.className =
      "flex items-center gap-2 " +
      (activeSection === "portfolio-details" && selectedPortfolioId === portfolio.id ? "menu-active" : "");

    const branch = createElement("span", {
      className: "w-3 h-px bg-slate-200 shrink-0",
    });
    header.appendChild(branch);
    header.appendChild(createSidebarIcon("portfolios"));
    const label = document.createElement("span");
    label.className = "whitespace-nowrap";
    label.textContent = `${portfolio.name} - ${portfolio.client}`;
    header.appendChild(label);

    const chevron = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    chevron.setAttribute("viewBox", "0 0 20 20");
    chevron.setAttribute(
      "class",
      "ml-auto w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-150 " +
        (expanded ? "rotate-180" : "rotate-0"),
    );
    chevron.setAttribute("aria-hidden", "true");
    const chevronPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
    chevronPath.setAttribute("fill", "currentColor");
    chevronPath.setAttribute("d", "M5.5 8L10 12.5 14.5 8z");
    chevron.appendChild(chevronPath);
    header.appendChild(chevron);

    header.addEventListener("click", (e) => {
      e.preventDefault();
      const alreadyViewingThisPortfolio =
        activeSection === "portfolio-details" && selectedPortfolioId === portfolio.id;
      const expanded = expandedPortfolioIds.has(portfolio.id);
      if (alreadyViewingThisPortfolio && expanded) {
        expandedPortfolioIds.delete(portfolio.id);
      } else {
        expandedPortfolioIds.add(portfolio.id);
        selectedPortfolioId = portfolio.id;
        selectedProjectId = null;
        activeSection = "portfolio-details";
      }
      render();
    });

    li.appendChild(header);

    if (expanded) {
      const subUl = document.createElement("ul");
      subUl.className = "pl-4 ml-2 border-l border-slate-200";
      const relatedProjects = projects
        .filter((p) => p.portfolioId === portfolio.id)
        .sort((a, b) => a.name.localeCompare(b.name));
      relatedProjects.forEach((project) => {
      const projLi = document.createElement("li");
      const projLink = document.createElement("a");
      projLink.href = "#";
      projLink.className =
        "flex items-center gap-2 " +
        (activeSection === "project-details" && selectedProjectId === project.id ? "menu-active" : "");
      const branchInner = createElement("span", {
        className: "w-3 h-px bg-slate-200 shrink-0",
      });
      projLink.appendChild(branchInner);
      projLink.appendChild(createSidebarIcon("projects"));
      projLink.appendChild(document.createTextNode(project.name));
        projLink.addEventListener("click", (e) => {
          e.preventDefault();
          selectedPortfolioId = portfolio.id;
          selectedProjectId = project.id;
          activeSection = "project-details";
          render();
        });
        projLi.appendChild(projLink);
        subUl.appendChild(projLi);
      });
      li.appendChild(subUl);
    }

    menu.appendChild(li);
  });

  // Settings (collapsible submenu)
  const settingsTitleLi = document.createElement("li");
  settingsTitleLi.className = "menu-title pt-3 text-slate-500 text-[0.65rem] font-semibold tracking-widest uppercase";
  settingsTitleLi.textContent = "Settings";
  menu.appendChild(settingsTitleLi);
  const settingsUl = document.createElement("ul");
  settingsUl.className = "mt-1 space-y-0.5";
  for (const item of [
    { section: "admin-portfolios" as const, label: "Portfolios", icon: "portfolios" as const },
    { section: "admin-projects" as const, label: "Projects", icon: "projects" as const },
    { section: "admin-resources" as const, label: "Resources", icon: "resources" as const },
  ]) {
    const sli = document.createElement("li");
    const a = document.createElement("a");
    a.href = "#";
    a.className = "flex items-center gap-2 " + (activeSection === item.section ? "menu-active" : "");
    const branch = createElement("span", {
      className: "w-3 h-px bg-slate-200 shrink-0",
    });
    a.appendChild(branch);
    a.appendChild(createSidebarIcon(item.icon));
    a.appendChild(document.createTextNode(item.label));
    a.addEventListener("click", (e) => {
      e.preventDefault();
      activeSection = item.section;
      render();
    });
    sli.appendChild(a);
    settingsUl.appendChild(sli);
  }
  menu.appendChild(settingsUl);

  // Help
  const helpTitleLi = document.createElement("li");
  helpTitleLi.className = "menu-title pt-3 text-slate-500 text-[0.65rem] font-semibold tracking-widest uppercase";
  helpTitleLi.textContent = "Help";
  menu.appendChild(helpTitleLi);
  const helpLi = document.createElement("li");
  const helpLink = document.createElement("a");
  helpLink.href = "#";
  helpLink.className = "flex items-center gap-2 " + (activeSection === "help-links" ? "menu-active" : "");
  const helpBranch = createElement("span", {
    className: "w-3 h-px bg-slate-200 shrink-0",
  });
  helpLink.appendChild(helpBranch);
  helpLink.appendChild(createSidebarIcon("links"));
  helpLink.appendChild(document.createTextNode("Useful Links"));
  helpLink.addEventListener("click", (e) => {
    e.preventDefault();
    activeSection = "help-links";
    render();
  });
  helpLi.appendChild(helpLink);
  menu.appendChild(helpLi);

  nav.appendChild(menu);

  sidebar.appendChild(logo);
  sidebar.appendChild(nav);

  const footer = createElement("div", {
    className: "mt-auto pt-4 pb-3 px-5 border-t border-slate-200 text-[0.75rem] text-slate-500 text-center",
  });
  {
    const today = new Date();
    let footerText = today.toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    // Capitalize each word (including accents) and use 'De' with capital D
    footerText = footerText
      .replace(/\b([a-záéíóúñ])/g, (m) => m.toUpperCase())
      .replace(/\sde\s/gi, " De ");
    footer.textContent = footerText;
  }
  sidebar.appendChild(footer);

  return sidebar;
}

function renderTopBar(): HTMLElement {
  const topbar = createElement("div", {
    className:
      "flex items-center justify-between h-14 shrink-0 px-4 md:px-5 border-b border-slate-200 bg-slate-50 gap-2",
  });

  const breadcrumbsWrap = createElement("nav", {
    className: "breadcrumbs text-xs text-slate-500 min-w-0 flex-1",
  });
  const breadcrumbsList = document.createElement("ul");
  function addBreadcrumbLi(content: string, isCurrent: boolean, goToSection?: SectionKey) {
    const li = document.createElement("li");
    if (isCurrent) {
      const span = document.createElement("span");
      span.textContent = content;
      li.appendChild(span);
    } else if (goToSection != null) {
      const a = document.createElement("a");
      a.href = "#";
      a.textContent = content;
      a.addEventListener("click", (e) => {
        e.preventDefault();
        activeSection = goToSection;
        if (goToSection === "overview") {
          selectedPortfolioId = portfolios[0]?.id ?? null;
          selectedProjectId = null;
        }
        render();
      });
      li.appendChild(a);
    }
    breadcrumbsList.appendChild(li);
  }
  if (activeSection === "overview") {
    addBreadcrumbLi("Dashboard", true);
  } else if (activeSection === "portfolio-details") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Portfolio details", true);
  } else if (activeSection === "project-details") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Portfolio details", false, "portfolio-details");
    const currentProject =
      selectedProjectId != null ? projects.find((p) => p.id === selectedProjectId) : null;
    addBreadcrumbLi(currentProject?.name ?? "Project", true);
  } else if (activeSection === "admin-portfolios") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Admin", false, "admin-portfolios");
    addBreadcrumbLi("Portfolios", true);
  } else if (activeSection === "admin-projects") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Admin", false, "admin-portfolios");
    addBreadcrumbLi("Projects", true);
  } else if (activeSection === "admin-resources") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Admin", false, "admin-portfolios");
    addBreadcrumbLi("Resources", true);
  } else if (activeSection === "help-links") {
    addBreadcrumbLi("Dashboard", false, "overview");
    addBreadcrumbLi("Useful Links", true);
  }
  breadcrumbsWrap.appendChild(breadcrumbsList);
  topbar.appendChild(breadcrumbsWrap);

  const right = createElement("div", { className: "flex items-center gap-2 shrink-0" });

  const todayYMD = new Date().toISOString().slice(0, 10);
  const in30Days = new Date();
  in30Days.setDate(in30Days.getDate() + 30);
  const in30DaysYMD = in30Days.toISOString().slice(0, 10);
  const projectsSowEndingSoon = projects.filter((p) => {
    const end = p.sowEndDate;
    if (!end) return false;
    return end >= todayYMD && end <= in30DaysYMD;
  });
  const allocationsEndingSoon = projectTeamMembers.filter((m) => {
    const end = m.assignmentEndDate;
    if (!end) return false;
    return end >= todayYMD && end <= in30DaysYMD;
  });
  const totalNotificationCount = projectsSowEndingSoon.length + allocationsEndingSoon.length;

  const notificationDropdown = createElement("div", { className: "dropdown dropdown-end" });
  const notificationBtn = createElement("button", {
    className:
      "btn btn-ghost btn-sm btn-circle size-9 min-h-9 h-9 w-9 p-0 rounded-none relative " +
      "hover:bg-slate-100 active:bg-slate-200 border border-transparent hover:border-slate-200",
  }) as HTMLButtonElement;
  notificationBtn.type = "button";
  notificationBtn.setAttribute("aria-label", "Notifications");
  const bellSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  bellSvg.setAttribute("viewBox", "0 0 24 24");
  bellSvg.setAttribute("class", "w-5 h-5 shrink-0 stroke-current fill-none stroke-[1.5]");
  bellSvg.setAttribute("aria-hidden", "true");
  const bellPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  bellPath.setAttribute("stroke-linecap", "round");
  bellPath.setAttribute("stroke-linejoin", "round");
  bellPath.setAttribute(
    "d",
    "M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0",
  );
  bellSvg.appendChild(bellPath);
  notificationBtn.appendChild(bellSvg);
  if (totalNotificationCount > 0) {
    const badge = createElement("span", {
      className: "absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[0.65rem] font-semibold text-white ring-2 ring-slate-50",
    });
    badge.textContent = String(totalNotificationCount);
    notificationBtn.appendChild(badge);
  }
  const notifPanel = createElement("div", {
    className:
      "dropdown-content z-[100] mt-2 w-80 rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden",
  });
  const notifHeader = createElement("div", {
    className: "flex items-center gap-2 px-3 py-2.5 border-b border-slate-200 bg-slate-50",
  });
  const notifIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  notifIcon.setAttribute("class", "w-4 h-4 shrink-0 text-slate-500");
  notifIcon.setAttribute("fill", "none");
  notifIcon.setAttribute("viewBox", "0 0 24 24");
  notifIcon.setAttribute("stroke", "currentColor");
  notifIcon.setAttribute("stroke-width", "2");
  notifIcon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/>';
  notifHeader.appendChild(notifIcon);
  notifHeader.appendChild(createElement("span", { className: "text-xs font-semibold text-slate-700", text: "Notifications" }));
  notifPanel.appendChild(notifHeader);

  const contractsSection = createElement("div", { className: "border-b border-slate-100" });
  const contractsTitle = createElement("div", {
    className: "px-3 py-2 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50/80",
  });
  contractsTitle.textContent = "Contracts ending soon";
  contractsSection.appendChild(contractsTitle);
  const notifList = createElement("div", { className: "max-h-48 overflow-y-auto" });
  if (projectsSowEndingSoon.length === 0) {
    notifList.appendChild(
      createElement("p", { className: "px-3 py-3 text-xs text-slate-500", text: "No contracts ending in the next 30 days" }),
    );
  } else {
    projectsSowEndingSoon.forEach((p) => {
      const endDate = p.sowEndDate ? new Date(p.sowEndDate) : null;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffMs = endDate ? endDate.getTime() - today.getTime() : 0;
      const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      const isUrgent = daysLeft < 15;
      const portfolio = portfolios.find((pf) => pf.id === p.portfolioId);
      const row = createElement("div", {
        className:
          "flex items-start gap-2 px-3 py-2.5 border-b border-slate-100 last:border-b-0 border-l-2 hover:bg-slate-50 cursor-pointer transition-colors " +
          (isUrgent ? "border-l-red-500" : "border-l-amber-400"),
      });
      const left = createElement("div", { className: "min-w-0 flex-1" });
      left.appendChild(createElement("div", { className: "text-xs font-medium text-slate-800 truncate", text: p.name }));
      left.appendChild(createElement("div", { className: "text-[0.65rem] text-slate-500 truncate", text: portfolio ? `${portfolio.client} · ${portfolio.name}` : "" }));
      row.appendChild(left);
      const daysBadge = createElement("span", {
        className:
          "shrink-0 rounded-md px-2 py-0.5 text-[0.65rem] font-medium tabular-nums " +
          (isUrgent ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"),
      });
      daysBadge.textContent = daysLeft <= 1 ? (daysLeft === 1 ? "1 day" : "Today") : `${daysLeft} days`;
      row.appendChild(daysBadge);
      row.addEventListener("click", () => {
        notificationDropdown.classList.remove("dropdown-open");
        selectedPortfolioId = p.portfolioId;
        selectedProjectId = p.id;
        activeSection = "project-details";
        activeProjectDetailsTab = "details";
        render();
      });
      notifList.appendChild(row);
    });
  }
  contractsSection.appendChild(notifList);
  notifPanel.appendChild(contractsSection);

  const allocationsSection = createElement("div", {});
  const allocationsTitle = createElement("div", {
    className: "px-3 py-2 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500 bg-slate-50/80",
  });
  allocationsTitle.textContent = "Allocations ending soon";
  allocationsSection.appendChild(allocationsTitle);
  const allocList = createElement("div", { className: "max-h-48 overflow-y-auto" });
  if (allocationsEndingSoon.length === 0) {
    allocList.appendChild(
      createElement("p", { className: "px-3 py-3 text-xs text-slate-500", text: "No resource allocations ending in the next 30 days" }),
    );
  } else {
    allocationsEndingSoon.forEach((m) => {
      const endDate = m.assignmentEndDate ? new Date(m.assignmentEndDate) : null;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffMs = endDate ? endDate.getTime() - today.getTime() : 0;
      const daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      const isUrgent = daysLeft < 15;
      const project = projects.find((pr) => pr.id === m.projectId);
      const row = createElement("div", {
        className:
          "flex items-start gap-2 px-3 py-2.5 border-b border-slate-100 last:border-b-0 border-l-2 hover:bg-slate-50 cursor-pointer transition-colors " +
          (isUrgent ? "border-l-red-500" : "border-l-amber-400"),
      });
      const left = createElement("div", { className: "min-w-0 flex-1" });
      left.appendChild(createElement("div", { className: "text-xs font-medium text-slate-800 truncate", text: m.employeeName }));
      left.appendChild(
        createElement("div", {
          className: "text-[0.65rem] text-slate-500 truncate",
          text: project ? `${project.name} · ${m.mercerRole}` : m.mercerRole,
        }),
      );
      row.appendChild(left);
      const daysBadge = createElement("span", {
        className:
          "shrink-0 rounded-md px-2 py-0.5 text-[0.65rem] font-medium tabular-nums " +
          (isUrgent ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"),
      });
      daysBadge.textContent = daysLeft <= 1 ? (daysLeft === 1 ? "1 day" : "Today") : `${daysLeft} days`;
      row.appendChild(daysBadge);
      row.addEventListener("click", () => {
        notificationDropdown.classList.remove("dropdown-open");
        if (project) {
          selectedPortfolioId = project.portfolioId;
          selectedProjectId = project.id;
          activeSection = "project-details";
          activeProjectDetailsTab = "details";
        } else {
          activeSection = "admin-resources";
        }
        render();
      });
      allocList.appendChild(row);
    });
  }
  allocationsSection.appendChild(allocList);
  notifPanel.appendChild(allocationsSection);
  notificationBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    notificationDropdown.classList.toggle("dropdown-open");
    const close = () => {
      notificationDropdown.classList.remove("dropdown-open");
      document.removeEventListener("click", close);
    };
    setTimeout(() => document.addEventListener("click", close), 0);
  });
  notificationDropdown.appendChild(notificationBtn);
  notificationDropdown.appendChild(notifPanel);
  right.appendChild(notificationDropdown);

  const svgNS = "http://www.w3.org/2000/svg";
  const logoutTopBtn = createElement("button", {
    type: "button",
    className:
      "btn btn-ghost btn-xs gap-1 normal-case min-h-7 h-7 rounded-md px-1.5 " +
      "hover:bg-slate-100 active:bg-slate-200 border border-transparent hover:border-slate-200 text-slate-600",
  }) as HTMLButtonElement;
  logoutTopBtn.setAttribute("aria-label", "Log out");
  /* Lucide log-out — https://lucide.dev/icons/log-out (ISC) */
  const loSvg = document.createElementNS(svgNS, "svg");
  loSvg.setAttribute("viewBox", "0 0 24 24");
  loSvg.setAttribute(
    "class",
    "w-3.5 h-3.5 shrink-0 stroke-current fill-none [stroke-width:2] stroke-linecap-round stroke-linejoin-round",
  );
  loSvg.setAttribute("aria-hidden", "true");
  for (const d of [
    "m16 17 5-5-5-5",
    "M21 12H9",
    "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4",
  ]) {
    const p = document.createElementNS(svgNS, "path");
    p.setAttribute("d", d);
    loSvg.appendChild(p);
  }
  logoutTopBtn.appendChild(loSvg);
  logoutTopBtn.appendChild(createElement("span", { className: "text-xs font-medium leading-none", text: "Log out" }));
  logoutTopBtn.addEventListener("click", async () => {
    if (supabase) await supabase.auth.signOut();
  });
  right.appendChild(logoutTopBtn);
  topbar.appendChild(right);
  return topbar;
}

function renderMainArea(): HTMLElement {
  const wrapper = createElement("div", {
    className: "flex-1 min-w-0 flex flex-col bg-white",
  });
  wrapper.appendChild(renderTopBar());

  const main = createElement("div", {
    className: "flex-1 min-w-0 pt-12 pb-10 px-8 flex flex-col gap-4 overflow-auto md:px-14 lg:px-20",
  });

  const header = createElement("header", {
    className: "flex flex-col gap-1 mb-1",
  });

  let titleText = "";
  let subtitleText = "";
  if (activeSection === "overview") {
    titleText = "Dashboard";
    subtitleText = "Portfolio's Overview";
  } else if (
    activeSection === "admin-portfolios" ||
    activeSection === "admin-projects" ||
    activeSection === "admin-resources"
  ) {
    titleText =
      activeSection === "admin-portfolios"
        ? "Portfolios"
        : activeSection === "admin-projects"
          ? "Projects"
          : "Resources";
    subtitleText =
      activeSection === "admin-portfolios"
        ? "Create and manage portfolios."
        : activeSection === "admin-projects"
          ? "Create and manage projects for a selected portfolio."
          : "Create and manage resources for your projects.";
  } else if (activeSection === "portfolio-details") {
    const portfolio = portfolios.find((p) => p.id === selectedPortfolioId);
    titleText = portfolio ? `${portfolio.client} · ${portfolio.name}` : "Portfolio details";
    subtitleText = portfolio ? "Overview" : "";
  } else if (activeSection === "project-details") {
    const currentProject =
      selectedProjectId != null ? projects.find((p) => p.id === selectedProjectId) : null;
    titleText = currentProject?.name ?? "Project";
    subtitleText = "Project Details";
  }
  if (activeSection === "help-links") {
    titleText = "Useful Links";
    subtitleText = "Quick access to help and documentation.";
  }
  const title = createElement("h1", {
    className: "m-0 text-base font-semibold text-slate-700",
    text: titleText,
  });
  const subtitle = createElement("p", {
    className: "m-0 text-xs text-slate-500",
    text: subtitleText,
  });

  if ((activeSection === "portfolio-details" && selectedPortfolioId != null) || activeSection === "overview") {
    const periodLabel =
      portfolioOverviewQuarter === "last-year"
        ? "Last Year"
        : portfolioOverviewQuarter == null
          ? "This Year"
          : `Q${portfolioOverviewQuarter}`;
    const headerRow = createElement("div", { className: "flex justify-between items-start gap-4 w-full" });
    const titleBlock = createElement("div", { className: "min-w-0" });
    titleBlock.appendChild(title);
    if (subtitleText) titleBlock.appendChild(subtitle);
    headerRow.appendChild(titleBlock);
    const periodDropdown = createElement("div", { className: "dropdown dropdown-end shrink-0" });
    const periodTrigger = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm gap-2 normal-case rounded-md bg-slate-100 text-slate-600 border-0 hover:bg-slate-200 min-h-9 h-9 px-3 transition-colors",
    }) as HTMLButtonElement;
    const calendarIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    calendarIcon.setAttribute("class", "w-4 h-4 shrink-0 text-slate-500");
    calendarIcon.setAttribute("viewBox", "0 0 24 24");
    calendarIcon.setAttribute("fill", "none");
    calendarIcon.setAttribute("stroke", "currentColor");
    calendarIcon.setAttribute("stroke-width", "1.5");
    calendarIcon.setAttribute("stroke-linecap", "round");
    calendarIcon.setAttribute("stroke-linejoin", "round");
    calendarIcon.innerHTML = '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><path d="M16 2v4M8 2v4M3 10h18"/>';
    periodTrigger.appendChild(calendarIcon);
    periodTrigger.appendChild(createElement("span", { className: "text-xs font-normal", text: periodLabel }));
    periodDropdown.appendChild(periodTrigger);
    const periodMenu = createElement("ul", {
      className:
        "menu dropdown-content menu-sm z-[200] mt-2 min-w-[8rem] rounded-md bg-white border border-slate-200 shadow-lg p-1",
    });
    const currentYearLabel = new Date().getFullYear();
    const periodOptions: { value: "last-year" | "this-year" | 1 | 2 | 3 | 4; label: string }[] = [
      { value: "last-year", label: "Last Year" },
      { value: "this-year", label: "This Year" },
      { value: 1, label: `Q1 - ${currentYearLabel}` },
      { value: 2, label: `Q2 - ${currentYearLabel}` },
      { value: 3, label: `Q3 - ${currentYearLabel}` },
      { value: 4, label: `Q4 - ${currentYearLabel}` },
    ];
    periodOptions.forEach(({ value, label }) => {
      const li = createElement("li", {});
      const btn = createElement("button", { type: "button", className: "text-xs text-slate-600", text: label }) as HTMLButtonElement;
      btn.addEventListener("click", () => {
        portfolioOverviewQuarter = value === "this-year" ? null : value;
        render();
      });
      li.appendChild(btn);
      periodMenu.appendChild(li);
    });
    periodDropdown.appendChild(periodMenu);
    periodTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = periodDropdown.classList.toggle("dropdown-open");
      if (isOpen) {
        const close = () => {
          periodDropdown.classList.remove("dropdown-open");
          document.removeEventListener("click", close);
        };
        setTimeout(() => document.addEventListener("click", close), 0);
      }
    });
    const filtersWrap = createElement("div", { className: "flex items-center gap-2 shrink-0" });
    filtersWrap.appendChild(periodDropdown);
    const pdfBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm gap-2 normal-case rounded-md bg-slate-100 text-slate-600 border-0 hover:bg-slate-200 min-h-9 h-9 px-3 transition-colors",
    }) as HTMLButtonElement;
    const pdfIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    pdfIcon.setAttribute("class", "w-4 h-4 shrink-0");
    pdfIcon.setAttribute("viewBox", "0 0 24 24");
    pdfIcon.setAttribute("fill", "none");
    pdfIcon.setAttribute("stroke", "currentColor");
    pdfIcon.setAttribute("stroke-width", "1.5");
    pdfIcon.setAttribute("stroke-linecap", "round");
    pdfIcon.setAttribute("stroke-linejoin", "round");
    pdfIcon.innerHTML = '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>';
    pdfBtn.appendChild(pdfIcon);
    pdfBtn.appendChild(createElement("span", { className: "text-xs font-normal", text: "Export PDF" }));
    pdfBtn.addEventListener("click", () => {
      const styleId = "print-report-style";
      const headerId = "print-report-header";
      if (document.getElementById(styleId)) return;
      const periodLabel =
        portfolioOverviewQuarter === "last-year"
          ? "Last Year"
          : portfolioOverviewQuarter == null
            ? "This Year"
            : `Q${portfolioOverviewQuarter}`;
      const generatedDate = new Date().toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const isDashboard = activeSection === "overview";
      const contentId = isDashboard ? "dashboard-content" : "portfolio-details-content";
      const contentEl = document.getElementById(contentId);
      if (!contentEl) return;
      const reportTitle = isDashboard
        ? "Dashboard"
        : (() => {
            const portfolio = portfolios.find((p) => p.id === selectedPortfolioId);
            return portfolio ? `${portfolio.client} · ${portfolio.name}` : "Portfolio details";
          })();
      const printHeader = document.createElement("div");
      printHeader.id = headerId;
      printHeader.className = "border-b border-slate-200 pb-4 mb-4 text-left";
      printHeader.style.display = "none";
      printHeader.innerHTML = `
        <h1 class="m-0 text-xl font-bold text-slate-800">${reportTitle}</h1>
        <p class="m-0 mt-1 text-sm text-slate-500">${periodLabel} · Generated ${generatedDate}</p>
      `;
      contentEl.insertBefore(printHeader, contentEl.firstChild);
      const dashboardPrintCss = isDashboard
        ? `
          #dashboard-content .dashboard-top-row { page-break-inside: avoid; }
          #dashboard-content .dashboard-top-row [class*="aspect-"] { min-height: 140px; max-height: 200px; }
          #dashboard-content .dashboard-top-row svg { width: 100% !important; height: 100% !important; }
          #dashboard-content .dashboard-carousel { page-break-inside: avoid; }
          #dashboard-content .dashboard-carousel .flex.overflow-x-auto { overflow: visible !important; flex-wrap: wrap !important; }
          #dashboard-content .dashboard-table-section { page-break-inside: avoid; }
          #dashboard-content .dashboard-table-section .overflow-x-auto { overflow: visible !important; }
          #dashboard-content .dashboard-table-section table { font-size: 0.7rem; }
          #dashboard-content .dashboard-pagination { display: none !important; }
        `
        : `
          #portfolio-details-content .portfolio-details-charts { grid-template-columns: 1fr !important; gap: 1.5rem !important; }
          #portfolio-details-content .portfolio-details-charts > * { page-break-inside: avoid; max-width: 100% !important; }
          #portfolio-details-content .portfolio-details-charts [class*="aspect-"] { min-height: 180px; max-height: 220px; }
          #portfolio-details-content .portfolio-details-charts svg { width: 100% !important; height: 100% !important; }
          #portfolio-details-content .portfolio-details-leads,
          #portfolio-details-content .portfolio-details-stats { page-break-inside: avoid; }
          #portfolio-details-content .portfolio-details-treemap-team { grid-template-columns: 1fr !important; page-break-inside: avoid; }
          #portfolio-details-content .portfolio-details-treemap-team svg { max-width: 100% !important; }
          #portfolio-details-content .portfolio-details-table { page-break-inside: avoid; }
          #portfolio-details-content table { font-size: 0.7rem; }
          #portfolio-details-content .portfolio-details-table .overflow-x-auto { overflow: visible !important; }
          #portfolio-details-content .portfolio-details-pagination { display: none !important; }
        `;
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        @page { margin: 1.5cm; size: A4; }
        @media print {
          body * { visibility: hidden; }
          #${contentId},
          #${contentId} * { visibility: visible; }
          #${contentId} {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            max-width: none;
            padding: 0 1rem;
            box-sizing: border-box;
            font-size: 11pt;
            background: white;
          }
          #${contentId} #${headerId} { display: block !important; }
          ${dashboardPrintCss}
        }
      `;
      document.head.appendChild(style);
      window.print();
      const cleanup = () => {
        document.getElementById(styleId)?.remove();
        document.getElementById(headerId)?.remove();
        window.removeEventListener("afterprint", cleanup);
      };
      window.addEventListener("afterprint", cleanup);
      setTimeout(cleanup, 2000);
    });
    filtersWrap.appendChild(pdfBtn);
    headerRow.appendChild(filtersWrap);
    header.appendChild(headerRow);
  } else if (activeSection === "project-details") {
    const headerRow = createElement("div", { className: "flex justify-between items-center gap-4 w-full" });
    const titleBlock = createElement("div", { className: "min-w-0" });
    titleBlock.appendChild(title);
    if (subtitleText) titleBlock.appendChild(subtitle);
    headerRow.appendChild(titleBlock);
    const projectForHeader =
      selectedProjectId != null ? projects.find((x) => x.id === selectedProjectId) : null;
    const hasRed =
      projectForHeader?.scopeTimeline === "Red" ||
      projectForHeader?.risks === "Red" ||
      projectForHeader?.capacityVsPlan === "Red";
    const hasAmber =
      projectForHeader?.scopeTimeline === "Amber" ||
      projectForHeader?.risks === "Amber" ||
      projectForHeader?.capacityVsPlan === "Amber";
    const allGreen =
      projectForHeader?.scopeTimeline === "Green" &&
      projectForHeader?.risks === "Green" &&
      projectForHeader?.capacityVsPlan === "Green";
    let overallStatusValue: "Green" | "Amber" | "Red" | "" = "";
    if (hasRed) overallStatusValue = "Red";
    else if (hasAmber) overallStatusValue = "Amber";
    else if (allGreen) overallStatusValue = "Green";
    const overallStatusBadge = createElement("span", {
      className:
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold shrink-0 " +
        (overallStatusValue === "Green"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : overallStatusValue === "Amber"
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : overallStatusValue === "Red"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-slate-200 bg-slate-100 text-slate-600"),
    });
    const overallStatusDot = createElement("span", {
      className:
        "shrink-0 w-2 h-2 rounded-full " +
        (overallStatusValue === "Green"
          ? "bg-emerald-500"
          : overallStatusValue === "Amber"
            ? "bg-amber-500"
            : overallStatusValue === "Red"
              ? "bg-red-500"
              : "bg-slate-400"),
    });
    overallStatusBadge.appendChild(overallStatusDot);
    overallStatusBadge.appendChild(document.createTextNode(overallStatusValue || "—"));
    headerRow.appendChild(overallStatusBadge);
    header.appendChild(headerRow);
  } else {
    header.appendChild(title);
    header.appendChild(subtitle);
  }

  main.appendChild(header);

  if (activeSection === "overview") {
    const panel = createElement("div", { className: "flex flex-col gap-4 max-w-full" });
    panel.appendChild(renderDashboardPortfolios());
    main.appendChild(panel);
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "portfolio-details") {
    main.appendChild(renderPortfolioDetails());
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "project-details") {
    main.appendChild(renderProjectDetails());
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "admin-portfolios") {
    const panel = createElement("div", { className: "flex flex-col gap-4 max-w-full" });
    panel.appendChild(renderPortfoliosSection());
    main.appendChild(panel);
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "admin-projects") {
    const panel = createElement("div", { className: "flex flex-col gap-4 max-w-full" });
    panel.appendChild(renderProjectsSection());
    main.appendChild(panel);
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "admin-resources") {
    const panel = createElement("div", { className: "flex flex-col gap-4 max-w-full" });
    panel.appendChild(renderResourcesSection());
    main.appendChild(panel);
    wrapper.appendChild(main);
    return wrapper;
  }

  if (activeSection === "help-links") {
    const panel = createElement("div", { className: "flex flex-col gap-4 max-w-full" });
    panel.appendChild(renderHelpLinksSection());
    main.appendChild(panel);
    wrapper.appendChild(main);
    return wrapper;
  }

  wrapper.appendChild(main);
  return wrapper;
}

function renderDashboardPortfolios(): HTMLElement {
  const wrap = createElement("div", { className: "flex flex-col gap-4" });
  wrap.id = "dashboard-content";

  const currentYear = new Date().getFullYear();
  const q = portfolioOverviewQuarter;
  const dataYear = q === "last-year" ? currentYear - 1 : currentYear;
  const quarterMonths =
    q === "last-year" || q == null
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : q === 1
        ? [1, 2, 3]
        : q === 2
          ? [4, 5, 6]
          : q === 3
            ? [7, 8, 9]
            : [10, 11, 12];
  const forecastMonths: string[] = quarterMonths.map((m) => `${dataYear}-${String(m).padStart(2, "0")}`);

  function getWorkingHoursForMonth(monthStr: string): number {
    return getForecastWorkingHoursForMonth(monthStr);
  }

  function isMonthInAssignment(member: ProjectTeamMember, monthStr: string): boolean {
    const start = member.assignmentStartDate?.slice(0, 7) ?? null;
    const end = member.assignmentEndDate?.slice(0, 7) ?? null;
    if (!start && !end) return true;
    if (start && monthStr < start) return false;
    if (end && monthStr > end) return false;
    return true;
  }

  function getCalculatedRevAndCost(member: ProjectTeamMember, monthStr: string): { rev: number; cost: number } {
    if (!isMonthInAssignment(member, monthStr)) return { rev: 0, cost: 0 };
    const hoursInMonth = getWorkingHoursForMonth(monthStr);
    const sowPct = member.sowAllocationPct / 100;
    const teamPct = member.teamAllocationPct / 100;
    const rev = hoursInMonth * sowPct * member.rate;
    const cost = hoursInMonth * teamPct * member.cost;
    const pto = getProjectPtoForecastDeductions(member, monthStr);
    return {
      rev: Math.max(0, rev - pto.rev),
      cost: Math.max(0, cost - pto.cost),
    };
  }

  const members = projectTeamMembers;
  const prevYear = currentYear - 1;
  const prevQ = portfolioOverviewQuarter;
  const prevPeriodMonths: string[] =
    prevQ === "last-year"
      ? Array.from({ length: 12 }, (_, i) => `${currentYear - 2}-${String(i + 1).padStart(2, "0")}`)
      : prevQ == null
        ? Array.from({ length: 12 }, (_, i) => `${prevYear}-${String(i + 1).padStart(2, "0")}`)
        : prevQ === 1
          ? [10, 11, 12].map((m) => `${prevYear}-${String(m).padStart(2, "0")}`)
          : prevQ === 2
            ? [1, 2, 3].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
            : prevQ === 3
              ? [4, 5, 6].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
              : [7, 8, 9].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`);
  const prevPeriodLabel =
    prevQ === "last-year"
      ? "year before"
      : prevQ == null
        ? "previous year"
        : prevQ === 1
          ? "Q4 last year"
          : prevQ === 2
            ? "Q1"
            : prevQ === 3
              ? "Q2"
              : "Q3";

  function sumForMonths(monthList: string[], memberList: ProjectTeamMember[]): { rev: number; cost: number } {
    let rev = 0;
    let cost = 0;
    memberList.forEach((m) => {
      monthList.forEach((monthStr) => {
        const rc = getCalculatedRevAndCost(m, monthStr);
        rev += rc.rev;
        cost += rc.cost;
      });
    });
    return { rev, cost };
  }

  const { rev: totalRevenue, cost: totalCost } = sumForMonths(forecastMonths, members);
  const { rev: totalRevenuePrev, cost: totalCostPrev } = sumForMonths(prevPeriodMonths, members);

  const revenueByMonth = forecastMonths.map((monthStr) => {
    let rev = 0;
    members.forEach((m) => {
      rev += getCalculatedRevAndCost(m, monthStr).rev;
    });
    return rev;
  });

  const costByMonth = forecastMonths.map((monthStr) => {
    let cost = 0;
    members.forEach((m) => {
      cost += getCalculatedRevAndCost(m, monthStr).cost;
    });
    return cost;
  });

  const portfolioRows = portfolios.map((portfolio) => {
    const related = projects.filter((p) => p.portfolioId === portfolio.id);
    const portfolioMembers = projectTeamMembers.filter((m) => related.some((p) => p.id === m.projectId));
    const { rev: revenue, cost } = sumForMonths(forecastMonths, portfolioMembers);
    const marginPct = revenue > 0 ? ((revenue - cost) / revenue) * 100 : 0;
    const roiPct = cost > 0 ? ((revenue - cost) / cost) * 100 : 0;
    return {
      portfolio,
      client: portfolio.client,
      revenue,
      cost,
      marginPct,
      roiPct,
      projectsCount: related.length,
    };
  });

  const topPortfolioByRevenue =
    portfolioRows.length > 0 ? portfolioRows.reduce((a, b) => (a.revenue >= b.revenue ? a : b)) : null;
  const topPortfolioName = topPortfolioByRevenue?.portfolio.name ?? "—";

  const projectRevenues = projects.map((project) => {
    const projectMembers = projectTeamMembers.filter((m) => m.projectId === project.id);
    const { rev: revenue } = sumForMonths(forecastMonths, projectMembers);
    return { project, revenue };
  });
  const TOP_PROJECTS_COUNT = 5;
  const topProjectsByRevenue = [...projectRevenues]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, TOP_PROJECTS_COUNT)
    .map(({ project, revenue }) => ({
      project,
      revenue,
      sharePct: totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0,
    }));

  const operativeMargin =
    totalRevenue > 0 ? (((totalRevenue - totalCost) / totalRevenue) * 100).toFixed(2) + "%" : "—";
  const roi = totalCost > 0 ? (((totalRevenue - totalCost) / totalCost) * 100).toFixed(2) + "%" : "—";

  const marginPrev =
    totalRevenuePrev > 0
      ? ((totalRevenuePrev - totalCostPrev) / totalRevenuePrev) * 100
      : null;
  const roiPrev =
    totalCostPrev > 0 ? (totalRevenuePrev - totalCostPrev) / totalCostPrev * 100 : null;
  const marginCur = totalRevenue > 0 ? (totalRevenue - totalCost) / totalRevenue * 100 : null;
  const roiCur = totalCost > 0 ? (totalRevenue - totalCost) / totalCost * 100 : null;

  function pctChange(current: number, previous: number): string | null {
    if (previous === 0) return null;
    const pct = ((current - previous) / previous) * 100;
    return (pct >= 0 ? "↑ " : "↓ ") + pct.toFixed(1) + "%";
  }

  const revenueChange = pctChange(totalRevenue, totalRevenuePrev);
  const costChange = pctChange(totalCost, totalCostPrev);
  const marginChange =
    marginCur != null && marginPrev != null ? pctChange(marginCur, marginPrev) : null;
  const roiChange = roiCur != null && roiPrev != null ? pctChange(roiCur, roiPrev) : null;

  const svgNS = "http://www.w3.org/2000/svg";
  const iconClass = "w-5 h-5";
  const iconStroke = 'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  function iconRevenue(): SVGElement {
    /* Lucide banknote-arrow-up — https://lucide.dev/icons/banknote-arrow-up (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${iconStroke} d="M18 12h.01"/><path ${iconStroke} d="M19 22v-6"/><path ${iconStroke} d="m22 19-3-3-3 3"/><path ${iconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconTrophy(): SVGElement {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M12 15v3M7 15h10l-1 7H8l-1-7zM12 15V9a3 3 0 00-6 0v6"/>`;
    return svg;
  }
  function iconCost(): SVGElement {
    /* Lucide banknote-arrow-down — https://lucide.dev/icons/banknote-arrow-down (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${iconStroke} d="m16 19 3 3 3-3"/><path ${iconStroke} d="M18 12h.01"/><path ${iconStroke} d="M19 16v6"/><path ${iconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconPercent(): SVGElement {
    /* Lucide hand-coins — https://lucide.dev/icons/hand-coins (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path ${iconStroke} d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path ${iconStroke} d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9" fill="none" ${iconStroke}/><circle cx="6" cy="5" r="3" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconChart(): SVGElement {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M3 3v18h18M7 16v-4M12 16v-8M17 16V7"/>`;
    return svg;
  }

  type StatColor = "text-indigo-600" | "text-secondary" | "text-success" | "text-warning" | "text-error" | "text-info";
  type StatItem = {
    title: string;
    value: string;
    change: string | null;
    vsLabel: string;
    icon: () => SVGElement;
    color: StatColor;
    invertChangeColor?: boolean;
  };
  const allStatItems: StatItem[] = [
    { title: "Portfolio count", value: String(portfolios.length), change: null, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconTrophy, color: "text-indigo-600" },
    { title: "Total Revenue", value: formatCurrency(totalRevenue), change: revenueChange, vsLabel: `vs. ${formatCurrency(totalRevenuePrev)} ${prevPeriodLabel}`, icon: iconRevenue, color: "text-success" },
    { title: "Top portfolio by revenue", value: topPortfolioName, change: null, vsLabel: `Year ${dataYear}`, icon: iconTrophy, color: "text-secondary" },
    { title: "Total Costs", value: formatCurrency(totalCost), change: costChange, vsLabel: `vs. ${formatCurrency(totalCostPrev)} ${prevPeriodLabel}`, icon: iconCost, color: "text-error", invertChangeColor: true },
    { title: "Operative Margin", value: operativeMargin, change: marginChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconPercent, color: "text-info" },
    { title: "ROI", value: roi, change: roiChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconChart, color: "text-indigo-600" },
  ];
  const statItemsAll = [
    allStatItems[1],
    allStatItems[3],
    allStatItems[4],
    allStatItems[5],
  ];

  function renderOneStat(item: StatItem, compact: boolean): HTMLElement {
    const stat = createElement("div", {
      className: compact
        ? "relative p-3 min-w-0 min-h-0 flex-1 flex flex-col w-full"
        : "stat rounded-none bg-white border border-slate-200/80 p-4 min-w-0",
    });
    const iconWrap = createElement("div", {
      className:
        "absolute top-3 right-3 z-10 w-7 h-7 rounded-md bg-slate-100 flex items-center justify-center text-slate-600 [&_svg]:w-4 [&_svg]:h-4",
    });
    iconWrap.appendChild(item.icon());
    stat.appendChild(iconWrap);
    const left = createElement("div", { className: "flex flex-col items-start min-w-0 flex-1 overflow-hidden pr-9" });
    left.appendChild(createElement("div", { className: "text-[0.65rem] font-medium text-slate-600 truncate w-full", text: item.title }));
    const valueRow = createElement("div", { className: "flex items-baseline gap-1.5 flex-nowrap min-w-0 mt-0.5" });
    valueRow.appendChild(createElement("span", { className: "text-sm font-bold text-slate-800 truncate min-w-0", text: item.value }));
    if (item.change !== null) {
      const isIncrease = item.change.startsWith("↑");
      const isGood = item.invertChangeColor ? !isIncrease : isIncrease;
      const badge = createElement("span", {
        className: `shrink-0 inline-flex items-center rounded-full px-1.5 py-0.5 text-[0.65rem] font-medium ${isGood ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`,
        text: item.change,
      });
      valueRow.appendChild(badge);
    }
    left.appendChild(valueRow);
    if (item.vsLabel) {
      left.appendChild(createElement("div", { className: "text-[0.65rem] text-slate-400 mt-0.5", text: item.vsLabel }));
    }
    stat.appendChild(left);
    return stat;
  }

  // Stats stacked in a column (left side) — same height as chart and top projects
  const statsColumn = createElement("div", {
    className: "flex flex-col gap-2 min-w-0 h-full",
  });
  statItemsAll.forEach((item) => {
    const cell = createElement("div", {
      className: "rounded-none bg-white border border-slate-200/80 min-w-0 min-h-0 flex-1 flex overflow-hidden",
    });
    cell.appendChild(renderOneStat(item, true));
    statsColumn.appendChild(cell);
  });

  const topRow = createElement("div", {
    className: "dashboard-top-row grid grid-cols-1 lg:grid-cols-[minmax(200px,240px)_1fr_280px] gap-2 w-full items-stretch",
  });
  topRow.appendChild(statsColumn);

  const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const chartCard = createElement("div", {
    className: "rounded-none bg-white border border-slate-200/80 p-4 min-w-0 flex flex-col h-full",
  });
  const chartTitle = createElement("h3", {
    className: "text-sm font-semibold text-slate-800 tracking-tight border-b border-slate-100 pb-1.5 mb-2",
    text: "Monthly Revenue vs Cost",
  });
  chartCard.appendChild(chartTitle);
  const chartLegend = createElement("div", {
    className: "flex items-center justify-center gap-4 pt-1.5 pb-0.5",
  });
  const legendRevenue = createElement("div", { className: "flex items-center gap-1.5" });
  const legendRevenueSwatch = createElement("div", {
    className: "w-2.5 h-2.5 rounded-sm bg-indigo-600 shrink-0",
  });
  legendRevenue.appendChild(legendRevenueSwatch);
  legendRevenue.appendChild(createElement("span", { className: "text-[0.7rem] text-slate-600", text: "Revenue" }));
  chartLegend.appendChild(legendRevenue);
  const legendCost = createElement("div", { className: "flex items-center gap-1.5" });
  const legendCostSwatch = createElement("div", {
    className: "w-2.5 h-2.5 rounded-sm bg-orange-400 shrink-0",
  });
  legendCost.appendChild(legendCostSwatch);
  legendCost.appendChild(createElement("span", { className: "text-[0.7rem] text-slate-600", text: "Cost" }));
  chartLegend.appendChild(legendCost);
  const yMax = Math.max(1, ...revenueByMonth, ...costByMonth);
  const chartWidth = 480;
  const chartHeight = 150;
  const padLeft = 48;
  const padRight = 12;
  const padTop = 6;
  const padBottom = 20;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const barGap = 10;
  const nMonths = forecastMonths.length;
  const barGroupWidth = (innerW - barGap * (nMonths - 1)) / Math.max(1, nMonths);
  const singleBarWidth = Math.max(4, (barGroupWidth - 4) / 2);

  const chartWrap = createElement("div", {
    className: "relative w-full flex-1 min-h-0 flex flex-col mt-3",
  });
  const chartSvgWrap = createElement("div", {
    className: "relative w-full overflow-hidden aspect-[480/150] min-h-0",
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "w-full h-full");
  svg.setAttribute("viewBox", `0 0 ${chartWidth} ${chartHeight}`);
  svg.setAttribute("preserveAspectRatio", "xMinYMid meet");

  const yTicks = 4;
  for (let i = 0; i <= yTicks; i++) {
    const val = (yMax / yTicks) * i;
    const y = padTop + innerH - (innerH * val) / yMax;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", String(padLeft));
    line.setAttribute("x2", String(chartWidth - padRight));
    line.setAttribute("y1", String(y));
    line.setAttribute("y2", String(y));
    line.setAttribute("stroke", "#e2e8f0");
    line.setAttribute("stroke-dasharray", "4 2");
    line.setAttribute("stroke-width", "0.5");
    svg.appendChild(line);
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(padLeft - 6));
    label.setAttribute("y", String(y + 3));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("class", "text-[0.4rem] fill-slate-500");
    label.textContent = val >= 1000 ? `$${(val / 1000).toFixed(0)}K` : "$0";
    svg.appendChild(label);
  }

  const tooltip = createElement("div", {
    className:
      "absolute z-10 py-3 px-4 rounded-lg bg-white border border-slate-200 pointer-events-none hidden text-left min-w-[140px] max-w-[220px]",
  });
  const tooltipLabel = createElement("div", { className: "text-xs text-slate-500 font-normal mb-1" });
  tooltipLabel.textContent = "Revenue & Cost";
  const tooltipAmount = createElement("div", { className: "text-lg font-bold text-slate-800" });
  const tooltipBreakdown = createElement("div", {
    className: "mt-2 pt-2 border-t border-slate-200 space-y-0.5 text-[0.7rem] text-slate-600",
  });
  tooltip.appendChild(tooltipLabel);
  tooltip.appendChild(tooltipAmount);
  tooltip.appendChild(tooltipBreakdown);
  revenueByMonth.forEach((revVal, i) => {
    const costVal = costByMonth[i] ?? 0;
    const groupX = padLeft + i * (barGroupWidth + barGap);
    const baseY = padTop + innerH;
    const revBarH = yMax > 0 ? (innerH * revVal) / yMax : 0;
    const costBarH = yMax > 0 ? (innerH * costVal) / yMax : 0;
    const revBarY = baseY - revBarH;
    const costBarY = baseY - costBarH;

    const revRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    revRect.setAttribute("x", String(groupX));
    revRect.setAttribute("y", String(revBarY));
    revRect.setAttribute("width", String(singleBarWidth));
    revRect.setAttribute("height", String(revBarH));
    revRect.setAttribute("rx", "3");
    revRect.setAttribute("fill", "#4f46e5");
    svg.appendChild(revRect);

    const costRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    costRect.setAttribute("x", String(groupX + singleBarWidth + 4));
    costRect.setAttribute("y", String(costBarY));
    costRect.setAttribute("width", String(singleBarWidth));
    costRect.setAttribute("height", String(costBarH));
    costRect.setAttribute("rx", "3");
    costRect.setAttribute("fill", "#fb923c");
    svg.appendChild(costRect);

    const monthIdx = Number(forecastMonths[i].split("-")[1]) - 1;
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(groupX + barGroupWidth / 2));
    label.setAttribute("y", String(chartHeight - 10));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("class", "text-[0.4rem] fill-slate-500");
    label.textContent = monthLabels[monthIdx];
    svg.appendChild(label);

    const hoverRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    hoverRect.setAttribute("x", String(groupX));
    hoverRect.setAttribute("y", String(padTop));
    hoverRect.setAttribute("width", String(barGroupWidth));
    hoverRect.setAttribute("height", String(innerH));
    hoverRect.setAttribute("fill", "transparent");
    hoverRect.setAttribute("class", "cursor-pointer");
    hoverRect.addEventListener("mouseenter", () => {
      tooltip.classList.remove("hidden");
      tooltipAmount.textContent = formatCurrency(revVal);
      tooltipBreakdown.innerHTML = "";
      const line1 = createElement("div", { className: "flex items-center gap-1.5" });
      line1.innerHTML =
        '<span class="w-2 h-2 rounded-full bg-indigo-500 inline-block"></span><span>Revenue: ' +
        formatCurrency(revVal) +
        "</span>";
      const line2 = createElement("div", { className: "flex items-center gap-1.5" });
      line2.innerHTML =
        '<span class="w-2 h-2 rounded-full bg-orange-400 inline-block"></span><span>Cost: ' +
        formatCurrency(costVal) +
        "</span>";
      tooltipBreakdown.appendChild(line1);
      tooltipBreakdown.appendChild(line2);
      const tooltipX = ((groupX + barGroupWidth / 2) / chartWidth) * 100;
      tooltip.style.left = `${tooltipX}%`;
      tooltip.style.bottom = "18px";
    });
    hoverRect.addEventListener("mouseleave", () => tooltip.classList.add("hidden"));
    svg.appendChild(hoverRect);
  });

  chartSvgWrap.appendChild(svg);
  chartSvgWrap.appendChild(tooltip);
  chartWrap.appendChild(chartSvgWrap);
  chartWrap.appendChild(chartLegend);
  chartCard.appendChild(chartWrap);

  const chartColumn = createElement("div", { className: "min-w-0" });
  chartColumn.appendChild(chartCard);
  topRow.appendChild(chartColumn);

  const topProjectsCard = createElement("div", {
    className: "rounded-2xl border border-slate-200 bg-white p-4 min-w-0 flex flex-col",
  });
  const topProjectsTitle = createElement("h3", {
    className: "text-sm font-semibold text-slate-800 border-b border-slate-100 pb-1.5 mb-2",
    text: "Top projects by revenue",
  });
  topProjectsCard.appendChild(topProjectsTitle);
  const topProjectsList = createElement("div", { className: "flex flex-col gap-2 flex-1 min-h-0" });
  topProjectsByRevenue.forEach(({ project, revenue, sharePct }) => {
    const portfolio = portfolios.find((p) => p.id === project.portfolioId);
    const portfolioName = portfolio?.name ?? "—";
    const row = createElement("div", { className: "flex flex-col gap-0.5 min-w-0" });
    const labelRow = createElement("div", { className: "flex items-center justify-between gap-2" });
    const nameEl = createElement("span", {
      className: "text-[0.7rem] font-medium text-slate-700 truncate",
      text: `${project.name} - ${portfolioName}`,
    });
    const pctEl = createElement("span", {
      className: "text-[0.7rem] text-slate-500 shrink-0",
      text: sharePct.toFixed(0) + "%",
    });
    labelRow.appendChild(nameEl);
    labelRow.appendChild(pctEl);
    row.appendChild(labelRow);
    const track = createElement("div", {
      className: "h-1.5 w-full rounded-full bg-slate-100 overflow-hidden",
    });
    const bar = createElement("div", {
      className: "h-full rounded-full bg-indigo-500",
    });
    bar.style.width = `${Math.min(100, sharePct)}%`;
    track.appendChild(bar);
    row.appendChild(track);
    topProjectsList.appendChild(row);
  });
  if (topProjectsByRevenue.length === 0) {
    const empty = createElement("p", {
      className: "text-[0.7rem] text-slate-500",
      text: "No project revenue in this period.",
    });
    topProjectsList.appendChild(empty);
  }
  topProjectsCard.appendChild(topProjectsList);

  const topProjectsFooter = createElement("div", {
    className: "mt-auto pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5",
  });
  if (topProjectsByRevenue.length > 0 && totalRevenue > 0) {
    const topSum = topProjectsByRevenue.reduce((s, x) => s + x.revenue, 0);
    const topPct = (topSum / totalRevenue) * 100;
    const footerIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    footerIcon.setAttribute("class", "w-3.5 h-3.5 text-slate-400 shrink-0");
    footerIcon.setAttribute("fill", "none");
    footerIcon.setAttribute("viewBox", "0 0 24 24");
    footerIcon.setAttribute("stroke", "currentColor");
    footerIcon.setAttribute("stroke-width", "1.5");
    footerIcon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z"/>';
    topProjectsFooter.appendChild(footerIcon);
    topProjectsFooter.appendChild(
      createElement("span", {
        className: "text-[0.65rem] text-slate-500",
        text: `Top ${topProjectsByRevenue.length} represent ${topPct.toFixed(0)}% of total revenue`,
      })
    );
  } else {
    topProjectsFooter.appendChild(
      createElement("span", {
        className: "text-[0.65rem] text-slate-400",
        text: "Based on selected period",
      })
    );
  }
  topProjectsCard.appendChild(topProjectsFooter);
  topRow.appendChild(topProjectsCard);

  // ---- Projects carousel (below title, above the three blocks)
  function getProjectOverallStatus(p: Project): "Green" | "Amber" | "Red" | null {
    const hasRed = p.scopeTimeline === "Red" || p.risks === "Red" || p.capacityVsPlan === "Red";
    const hasAmber = p.scopeTimeline === "Amber" || p.risks === "Amber" || p.capacityVsPlan === "Amber";
    const allGreen = p.scopeTimeline === "Green" && p.risks === "Green" && p.capacityVsPlan === "Green";
    if (hasRed) return "Red";
    if (hasAmber) return "Amber";
    if (allGreen) return "Green";
    return null;
  }
  function formatSOWDate(ymd: string | null): string {
    if (!ymd) return "—";
    const d = new Date(ymd);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  const carouselItems = projects.map((project) => {
    const portfolio = portfolios.find((po) => po.id === project.portfolioId);
    const deliveryLead = projectStakeholders.find(
      (s) => s.projectId === project.id && s.roleKey === "delivery_lead"
    )?.name ?? "—";
    const clientManager = projectStakeholders.find(
      (s) => s.projectId === project.id && s.roleKey === "client_manager"
    )?.name ?? "—";
    const overallStatus = getProjectOverallStatus(project);
    return {
      project,
      portfolioName: portfolio?.name ?? "—",
      overallStatus,
      sowEndDate: formatSOWDate(project.sowEndDate),
      deliveryLead,
      clientManager,
    };
  });

  const carouselSection = createElement("div", { className: "dashboard-carousel flex flex-col gap-3 w-full" });

  const carouselScrollWrap = createElement("div", {
    className: "relative w-full",
  });
  const carouselTrack = createElement("div", {
    className:
      "flex gap-3 overflow-x-auto pb-2 scroll-smooth snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
  });

  carouselItems.forEach((item) => {
    const card = createElement("div", {
      className:
        "snap-center shrink-0 w-[260px] rounded-lg border border-slate-200 bg-white overflow-hidden cursor-pointer " +
        "hover:bg-slate-50 transition-colors border-l-4 " +
        (item.overallStatus === "Green"
          ? "border-l-emerald-500"
          : item.overallStatus === "Amber"
            ? "border-l-amber-500"
            : item.overallStatus === "Red"
              ? "border-l-red-500"
              : "border-l-slate-400"),
    });
    const cardInner = createElement("div", { className: "p-3 flex flex-col gap-2" });
    const nameRow = createElement("div", { className: "flex items-start justify-between gap-2 min-w-0" });
    const nameEl = createElement("div", {
      className: "text-xs font-semibold text-slate-800 truncate min-w-0",
      text: item.project.name,
    });
    nameRow.appendChild(nameEl);
    const statusBadge = createElement("span", {
      className:
        "shrink-0 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[0.65rem] font-semibold " +
        (item.overallStatus === "Green"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : item.overallStatus === "Amber"
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : item.overallStatus === "Red"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-slate-200 bg-slate-100 text-slate-600"),
    });
    const statusDot = createElement("span", {
      className:
        "w-1 h-1 rounded-full " +
        (item.overallStatus === "Green" ? "bg-emerald-500" : item.overallStatus === "Amber" ? "bg-amber-500" : item.overallStatus === "Red" ? "bg-red-500" : "bg-slate-400"),
    });
    statusBadge.appendChild(statusDot);
    statusBadge.appendChild(document.createTextNode(item.overallStatus ?? "—"));
    nameRow.appendChild(statusBadge);
    cardInner.appendChild(nameRow);

    const metaRow = (label: string, value: string) => {
      const row = createElement("div", { className: "flex items-center gap-1.5 text-[0.7rem]" });
      row.appendChild(createElement("span", { className: "text-slate-400 shrink-0", text: label + ":" }));
      row.appendChild(createElement("span", { className: "text-slate-700 truncate", text: value }));
      return row;
    };
    cardInner.appendChild(metaRow("SOW End", item.sowEndDate));
    cardInner.appendChild(metaRow("Delivery Lead", item.deliveryLead));
    cardInner.appendChild(metaRow("Client Manager", item.clientManager));

    card.appendChild(cardInner);
    card.addEventListener("click", () => {
      selectedPortfolioId = item.project.portfolioId;
      selectedProjectId = item.project.id;
      activeSection = "project-details";
      render();
    });
    carouselTrack.appendChild(card);
  });

  const carouselPrev = createElement("button", {
    type: "button",
    className:
      "btn btn-sm btn-circle btn-ghost absolute left-0 top-1/2 -translate-y-1/2 z-10 " +
      "bg-white/90 border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-600",
  });
  const carouselNext = createElement("button", {
    type: "button",
    className:
      "btn btn-sm btn-circle btn-ghost absolute right-0 top-1/2 -translate-y-1/2 z-10 " +
      "bg-white/90 border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-600",
  });
  const chevron = (right: boolean) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "w-4 h-4");
    s.setAttribute("fill", "none");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2");
    s.innerHTML = right
      ? '<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>'
      : '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"/>';
    return s;
  };
  carouselPrev.appendChild(chevron(false));
  carouselNext.appendChild(chevron(true));
  carouselPrev.addEventListener("click", () => {
    carouselTrack.scrollBy({ left: -280, behavior: "smooth" });
  });
  carouselNext.addEventListener("click", () => {
    carouselTrack.scrollBy({ left: 280, behavior: "smooth" });
  });

  carouselScrollWrap.appendChild(carouselTrack);
  carouselScrollWrap.appendChild(carouselPrev);
  carouselScrollWrap.appendChild(carouselNext);
  carouselSection.appendChild(carouselScrollWrap);

  wrap.appendChild(carouselSection);
  const carouselDivider = createElement("div", {
    className: "h-px w-full bg-gradient-to-r from-transparent via-slate-200 to-transparent",
  });
  wrap.appendChild(carouselDivider);
  wrap.appendChild(topRow);

  const sortKey = dashboardPortfoliosSortKey;
  const sortDir = dashboardPortfoliosSortDir;
  const sortedRows = [...portfolioRows].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "name") cmp = a.portfolio.name.localeCompare(b.portfolio.name);
    else if (sortKey === "client") cmp = a.client.localeCompare(b.client);
    else if (sortKey === "revenue") cmp = a.revenue - b.revenue;
    else if (sortKey === "cost") cmp = a.cost - b.cost;
    else if (sortKey === "margin") cmp = a.marginPct - b.marginPct;
    else if (sortKey === "roi") cmp = a.roiPct - b.roiPct;
    else cmp = a.projectsCount - b.projectsCount;
    return sortDir === "asc" ? cmp : -cmp;
  });
  const totalPortfolios = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalPortfolios / DASHBOARD_PORTFOLIOS_PAGE_SIZE));
  const page = Math.min(dashboardPortfoliosPage, totalPages - 1);
  const start = page * DASHBOARD_PORTFOLIOS_PAGE_SIZE;
  const pageRows = sortedRows.slice(start, start + DASHBOARD_PORTFOLIOS_PAGE_SIZE);

  const tableSection = createElement("div", { className: "dashboard-table-section min-w-0 flex flex-col gap-4 h-full" });
  const tableTitle = createElement("h3", { className: "text-sm font-semibold text-slate-800", text: "Portfolios" });
  tableSection.appendChild(tableTitle);

  const tableWrap = createElement("div", {
    className: "overflow-x-auto rounded-box border border-slate-200 bg-white flex-1 min-h-0",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const cellClass = "text-xs text-slate-500 py-1.5";
  const headerCols: { key: typeof sortKey; label: string }[] = [
    { key: "name", label: "Portfolio" },
    { key: "client", label: "Client" },
    { key: "revenue", label: "Revenue" },
    { key: "cost", label: "Cost" },
    { key: "margin", label: "Margen" },
    { key: "roi", label: "ROI" },
    { key: "projects", label: "Projects" },
  ];
  headerCols.forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5";
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(sortKey === key, sortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      dashboardPortfoliosSortKey = key;
      dashboardPortfoliosSortDir = sortKey === key && sortDir === "asc" ? "desc" : "asc";
      dashboardPortfoliosPage = 0;
      render();
    });
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  pageRows.forEach((row) => {
    const tr = document.createElement("tr");
    tr.className = "border-slate-100 cursor-pointer hover:bg-slate-50";
    tr.addEventListener("click", () => {
      selectedPortfolioId = row.portfolio.id;
      activeSection = "portfolio-details";
      render();
    });
    const marginStr = row.revenue > 0 ? (((row.revenue - row.cost) / row.revenue) * 100).toFixed(1) + "%" : "—";
    const roiStr = row.cost > 0 ? (((row.revenue - row.cost) / row.cost) * 100).toFixed(1) + "%" : "—";
    tr.appendChild(createElement("td", { className: cellClass + " font-medium text-slate-700", text: row.portfolio.name }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: row.client }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: formatCurrency(row.revenue) }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: formatCurrency(row.cost) }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: marginStr }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: roiStr }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: String(row.projectsCount) }));
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  tableWrap.appendChild(table);
  tableSection.appendChild(tableWrap);

  const pagerRow = createElement("div", {
    className: "dashboard-pagination flex items-center justify-between gap-2 mt-2 text-xs text-slate-500 flex-wrap",
  });
  const startIdx = totalPortfolios === 0 ? 0 : page * DASHBOARD_PORTFOLIOS_PAGE_SIZE + 1;
  const endIdx = totalPortfolios === 0 ? 0 : Math.min((page + 1) * DASHBOARD_PORTFOLIOS_PAGE_SIZE, totalPortfolios);
  pagerRow.appendChild(
    createElement("span", {
      className: "text-xs text-slate-500",
      text: totalPortfolios === 0 ? "No portfolios" : `Showing ${startIdx}-${endIdx} of ${totalPortfolios}`,
    }),
  );
  const pagerBtns = createElement("div", { className: "flex items-center gap-1" });
  const prevBtn = createElement("button", {
    className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
    text: "‹",
  }) as HTMLButtonElement;
  const nextBtn = createElement("button", {
    className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
    text: "›",
  }) as HTMLButtonElement;
  prevBtn.disabled = page <= 0;
  nextBtn.disabled = page >= totalPages - 1 || totalPages <= 1;
  prevBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (page <= 0) return;
    dashboardPortfoliosPage = page - 1;
    render();
  });
  nextBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (page >= totalPages - 1) return;
    dashboardPortfoliosPage = page + 1;
    render();
  });
  pagerBtns.appendChild(prevBtn);
  pagerBtns.appendChild(nextBtn);
  pagerRow.appendChild(pagerBtns);
  tableSection.appendChild(pagerRow);

  wrap.appendChild(tableSection);

  return wrap;
}

function renderPortfolioDetails(): HTMLElement {
  const wrap = createElement("div", { className: "flex flex-col gap-4" });
  wrap.id = "portfolio-details-content";

  if (selectedPortfolioId == null) {
    const emptyProse = createElement("div", { className: PROSE_CONTENT });
    emptyProse.appendChild(
      createElement("p", {
        className: "text-slate-500",
        text: "No portfolio selected. Go to Admin > Portfolios to create or select one, then open Portfolio details.",
      }),
    );
    wrap.appendChild(emptyProse);
    return wrap;
  }

  const portfolio = portfolios.find((p) => p.id === selectedPortfolioId);

  if (!portfolio) {
    const emptyProse = createElement("div", { className: PROSE_CONTENT });
    emptyProse.appendChild(
      createElement("p", {
        className: "text-slate-500",
        text: "The selected portfolio no longer exists.",
      }),
    );
    wrap.appendChild(emptyProse);
    return wrap;
  }

  const related = projects.filter((p) => p.portfolioId === portfolio.id);
  const currentYear = new Date().getFullYear();
  const q = portfolioOverviewQuarter;
  const dataYear = q === "last-year" ? currentYear - 1 : currentYear;
  const quarterMonths =
    q === "last-year" || q == null
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
      : q === 1
        ? [1, 2, 3]
        : q === 2
          ? [4, 5, 6]
          : q === 3
            ? [7, 8, 9]
            : [10, 11, 12];
  const forecastMonths: string[] = quarterMonths.map((m) => `${dataYear}-${String(m).padStart(2, "0")}`);

  function getWorkingHoursForMonth(monthStr: string): number {
    return getForecastWorkingHoursForMonth(monthStr);
  }

  function isMonthInAssignment(member: ProjectTeamMember, monthStr: string): boolean {
    const start = member.assignmentStartDate?.slice(0, 7) ?? null;
    const end = member.assignmentEndDate?.slice(0, 7) ?? null;
    if (!start && !end) return true;
    if (start && monthStr < start) return false;
    if (end && monthStr > end) return false;
    return true;
  }

  function getCalculatedRevAndCost(member: ProjectTeamMember, monthStr: string): { rev: number; cost: number } {
    if (!isMonthInAssignment(member, monthStr)) return { rev: 0, cost: 0 };
    const hoursInMonth = getWorkingHoursForMonth(monthStr);
    const sowPct = member.sowAllocationPct / 100;
    const teamPct = member.teamAllocationPct / 100;
    const rev = hoursInMonth * sowPct * member.rate;
    const cost = hoursInMonth * teamPct * member.cost;
    const pto = getProjectPtoForecastDeductions(member, monthStr);
    return {
      rev: Math.max(0, rev - pto.rev),
      cost: Math.max(0, cost - pto.cost),
    };
  }

  const portfolioProjectIds = new Set(related.map((p) => p.id));
  const members = projectTeamMembers.filter((m) => portfolioProjectIds.has(m.projectId));

  const prevYear = currentYear - 1;
  const prevQ = portfolioOverviewQuarter;
  const prevPeriodMonths: string[] =
    prevQ === "last-year"
      ? Array.from({ length: 12 }, (_, i) => `${currentYear - 2}-${String(i + 1).padStart(2, "0")}`)
      : prevQ == null
        ? Array.from({ length: 12 }, (_, i) => `${prevYear}-${String(i + 1).padStart(2, "0")}`)
        : prevQ === 1
          ? [10, 11, 12].map((m) => `${prevYear}-${String(m).padStart(2, "0")}`)
          : prevQ === 2
            ? [1, 2, 3].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
            : prevQ === 3
              ? [4, 5, 6].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
              : [7, 8, 9].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`);
  const prevPeriodLabel =
    prevQ === "last-year"
      ? "year before"
      : prevQ == null
        ? "previous year"
        : prevQ === 1
          ? "Q4 last year"
          : prevQ === 2
            ? "Q1"
            : prevQ === 3
              ? "Q2"
              : "Q3";

  function sumForMonths(monthList: string[]): { rev: number; cost: number } {
    let rev = 0;
    let cost = 0;
    members.forEach((m) => {
      monthList.forEach((monthStr) => {
        const rc = getCalculatedRevAndCost(m, monthStr);
        rev += rc.rev;
        cost += rc.cost;
      });
    });
    return { rev, cost };
  }

  const { rev: totalRevenue, cost: totalCost } = sumForMonths(forecastMonths);
  const { rev: totalRevenuePrev, cost: totalCostPrev } = sumForMonths(prevPeriodMonths);

  const revenueByMonth = forecastMonths.map((monthStr) => {
    let rev = 0;
    members.forEach((m) => {
      rev += getCalculatedRevAndCost(m, monthStr).rev;
    });
    return rev;
  });

  const costByMonth = forecastMonths.map((monthStr) => {
    let cost = 0;
    members.forEach((m) => {
      cost += getCalculatedRevAndCost(m, monthStr).cost;
    });
    return cost;
  });

  const revenueByProject: { projectId: number; revenue: number }[] = [];
  const costByProject: { projectId: number; cost: number }[] = [];
  related.forEach((proj) => {
    let projectRev = 0;
    let projectCost = 0;
    members.filter((m) => m.projectId === proj.id).forEach((m) => {
      forecastMonths.forEach((monthStr) => {
        const rc = getCalculatedRevAndCost(m, monthStr);
        projectRev += rc.rev;
        projectCost += rc.cost;
      });
    });
    revenueByProject.push({ projectId: proj.id, revenue: projectRev });
    costByProject.push({ projectId: proj.id, cost: projectCost });
  });

  const revenueByMonthByProject: number[][] = forecastMonths.map((monthStr) =>
    related.map((proj) => {
      let rev = 0;
      members.filter((m) => m.projectId === proj.id).forEach((m) => {
        rev += getCalculatedRevAndCost(m, monthStr).rev;
      });
      return rev;
    }),
  );

  const topRevenueProject = revenueByProject.length > 0
    ? revenueByProject.reduce((a, b) => (a.revenue >= b.revenue ? a : b))
    : null;
  const topProjectName = topRevenueProject
    ? related.find((p) => p.id === topRevenueProject.projectId)?.name ?? "—"
    : "—";

  // Projects with activity (revenue or cost) in the selected period — used for count and summary
  const relatedInPeriod = related.filter((proj) => {
    const rev = revenueByProject.find((r) => r.projectId === proj.id)?.revenue ?? 0;
    const cost = costByProject.find((c) => c.projectId === proj.id)?.cost ?? 0;
    return rev > 0 || cost > 0;
  });

  const operativeMargin =
    totalRevenue > 0 ? (((totalRevenue - totalCost) / totalRevenue) * 100).toFixed(2) + "%" : "—";
  const roi = totalCost > 0 ? (((totalRevenue - totalCost) / totalCost) * 100).toFixed(2) + "%" : "—";

  const marginPrev =
    totalRevenuePrev > 0
      ? (((totalRevenuePrev - totalCostPrev) / totalRevenuePrev) * 100)
      : null;
  const roiPrev =
    totalCostPrev > 0 ? ((totalRevenuePrev - totalCostPrev) / totalCostPrev) * 100 : null;
  const marginCur = totalRevenue > 0 ? ((totalRevenue - totalCost) / totalRevenue) * 100 : null;
  const roiCur = totalCost > 0 ? ((totalRevenue - totalCost) / totalCost) * 100 : null;

  function pctChange(current: number, previous: number): string | null {
    if (previous === 0) return null;
    const pct = ((current - previous) / previous) * 100;
    return (pct >= 0 ? "↑ " : "↓ ") + pct.toFixed(1) + "%";
  }

  const revenueChange = pctChange(totalRevenue, totalRevenuePrev);
  const costChange = pctChange(totalCost, totalCostPrev);
  const marginChange =
    marginCur != null && marginPrev != null ? pctChange(marginCur, marginPrev) : null;
  const roiChange = roiCur != null && roiPrev != null ? pctChange(roiCur, roiPrev) : null;

  const svgNS = "http://www.w3.org/2000/svg";
  const iconClass = "w-5 h-5";
  const iconStroke = 'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
  function iconRevenue(): SVGElement {
    /* Lucide banknote-arrow-up — https://lucide.dev/icons/banknote-arrow-up (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${iconStroke} d="M18 12h.01"/><path ${iconStroke} d="M19 22v-6"/><path ${iconStroke} d="m22 19-3-3-3 3"/><path ${iconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconProjects(): SVGElement {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>`;
    return svg;
  }
  function iconTrophy(): SVGElement {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M6 9H4.5a2.5 2.5 0 010-5H6M18 9h1.5a2.5 2.5 0 000-5H18M4 22h16M12 15v3M7 15h10l-1 7H8l-1-7zM12 15V9a3 3 0 00-6 0v6"/>`;
    return svg;
  }
  function iconCost(): SVGElement {
    /* Lucide banknote-arrow-down — https://lucide.dev/icons/banknote-arrow-down (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${iconStroke} d="m16 19 3 3 3-3"/><path ${iconStroke} d="M18 12h.01"/><path ${iconStroke} d="M19 16v6"/><path ${iconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconPercent(): SVGElement {
    /* Lucide hand-coins — https://lucide.dev/icons/hand-coins (ISC) */
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path ${iconStroke} d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path ${iconStroke} d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9" fill="none" ${iconStroke}/><circle cx="6" cy="5" r="3" fill="none" ${iconStroke}/>`;
    return svg;
  }
  function iconChart(): SVGElement {
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", iconClass);
    svg.setAttribute("fill", "none");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.innerHTML = `<path ${iconStroke} d="M3 3v18h18M7 16v-4M12 16v-8M17 16V7"/>`;
    return svg;
  }

  type StatColor = "text-indigo-600" | "text-secondary" | "text-success" | "text-warning" | "text-error" | "text-info";
  type StatItem = {
    title: string;
    value: string;
    change: string | null;
    vsLabel: string;
    icon: () => SVGElement;
    color: StatColor;
    invertChangeColor?: boolean;
  };
  const allStatItems: StatItem[] = [
    { title: "Project count", value: String(relatedInPeriod.length), change: null, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconProjects, color: "text-indigo-600" },
    { title: "Revenue", value: formatCurrency(totalRevenue), change: revenueChange, vsLabel: `vs. ${formatCurrency(totalRevenuePrev)} ${prevPeriodLabel}`, icon: iconRevenue, color: "text-success" },
    { title: "Top project by revenue", value: topProjectName, change: null, vsLabel: `Year ${currentYear}`, icon: iconTrophy, color: "text-secondary" },
    { title: "Total costs", value: formatCurrency(totalCost), change: costChange, vsLabel: `vs. ${formatCurrency(totalCostPrev)} ${prevPeriodLabel}`, icon: iconCost, color: "text-error", invertChangeColor: true },
    { title: "Operative Margin", value: operativeMargin, change: marginChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconPercent, color: "text-info" },
    { title: "ROI", value: roi, change: roiChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: iconChart, color: "text-indigo-600" },
  ];
  const statItemsAll = [
    allStatItems[1], // Revenue
    allStatItems[3], // Total costs
    allStatItems[4], // Operative margin
    allStatItems[5], // ROI
  ];

  function renderOneStat(item: StatItem, compact = false): HTMLElement {
    const stat = createElement("div", {
      className: compact
        ? "p-5 min-w-0 h-full min-h-0 flex flex-row justify-between items-start gap-3"
        : "stat rounded-none bg-white border border-slate-200/80 p-4 min-w-0",
    });
    if (compact) {
      const left = createElement("div", { className: "flex flex-col items-start min-w-0 flex-1" });
      left.appendChild(createElement("div", { className: "text-xs font-medium text-slate-600 truncate w-full", text: item.title }));
      const valueRow = createElement("div", { className: "flex items-baseline gap-2 flex-wrap mt-1" });
      valueRow.appendChild(createElement("span", { className: "text-lg font-bold text-slate-800", text: item.value }));
      if (item.change !== null) {
        const isIncrease = item.change.startsWith("↑");
        const isGood = item.invertChangeColor ? !isIncrease : isIncrease;
        const badge = createElement("span", {
          className: `inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${isGood ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`,
          text: item.change,
        });
        valueRow.appendChild(badge);
      }
      left.appendChild(valueRow);
      if (item.vsLabel) {
        left.appendChild(createElement("div", { className: "text-xs text-slate-400 mt-1", text: item.vsLabel }));
      }
      stat.appendChild(left);
      const iconWrap = createElement("div", {
        className: "shrink-0 w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 [&_svg]:w-5 [&_svg]:h-5",
      });
      iconWrap.appendChild(item.icon());
      stat.appendChild(iconWrap);
    } else {
      const figure = createElement("div", { className: `stat-figure ${item.color} shrink-0` });
      figure.appendChild(item.icon());
      stat.appendChild(figure);
      stat.appendChild(createElement("div", { className: "stat-title text-xs font-medium text-slate-500", text: item.title }));
      stat.appendChild(createElement("div", { className: `stat-value text-lg font-bold ${item.color} mt-0.5`, text: item.value }));
      if (item.change !== null) {
        const isIncrease = item.change.startsWith("↑");
        const isGood = item.invertChangeColor ? !isIncrease : isIncrease;
        const badge = createElement("span", {
          className: `inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium mt-1 ${isGood ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`,
          text: item.change,
        });
        stat.appendChild(badge);
      }
    }
    return stat;
  }

  const leadsRow = createElement("div", {
    className: "portfolio-details-leads rounded-none bg-white border border-slate-200/80 p-4 min-w-0",
  });
  const leadsInner = createElement("div", {
    className: "flex flex-wrap items-center justify-between gap-4",
  });
  const leftBlock = createElement("div", { className: "flex flex-wrap items-center gap-10 shrink-0" });
  const leadItem = (label: string, value: string | null) => {
    const div = createElement("div", { className: "flex items-center gap-2 min-w-0" });
    const iconWrap = createElement("div", {
      className: "shrink-0 w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 [&_svg]:w-4 [&_svg]:h-4",
    });
    const userSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    userSvg.setAttribute("fill", "none");
    userSvg.setAttribute("viewBox", "0 0 24 24");
    userSvg.setAttribute("stroke", "currentColor");
    userSvg.setAttribute("stroke-width", "1.5");
    userSvg.setAttribute("stroke-linecap", "round");
    userSvg.setAttribute("stroke-linejoin", "round");
    userSvg.innerHTML =
      "<path d=\"M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4 21v-2a4 4 0 014-4h3.5M20 21v-2a4 4 0 00-4-4h-3.5\"/>";
    iconWrap.appendChild(userSvg);
    div.appendChild(iconWrap);
    const textWrap = createElement("div", { className: "flex flex-col min-w-0" });
    textWrap.appendChild(createElement("span", { className: "text-[0.65rem] font-medium text-slate-500 uppercase tracking-wide", text: label }));
    textWrap.appendChild(createElement("span", { className: "text-sm font-medium text-slate-800 truncate", text: value ?? "—" }));
    div.appendChild(textWrap);
    return div;
  };
  leftBlock.appendChild(leadItem("Client Manager", portfolio.clientManager));
  leftBlock.appendChild(leadItem("Technical Client Manager", portfolio.technicalClientManager));
  leadsInner.appendChild(leftBlock);

  const periodLabel =
    q === "last-year" ? "Last Year" : q == null ? "This Year" : `Q${q}`;
  const periodRangeLabel =
    q === "last-year" || q == null
      ? String(dataYear)
      : q === 1
        ? "Jan–Mar"
        : q === 2
          ? "Apr–Jun"
          : q === 3
            ? "Jul–Sep"
            : "Oct–Dec";
  const periodRangeText = q === "last-year" || q == null ? String(dataYear) : `${periodRangeLabel} ${dataYear}`;

  const summaryRight = createElement("div", {
    className: "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 border-l border-slate-200 pl-4 shrink-0",
  });
  const projectsCountEl = createElement("span", {
    className: "font-medium text-slate-600",
    text: `${relatedInPeriod.length} project${relatedInPeriod.length !== 1 ? "s" : ""}`,
  });
  const periodEl = createElement("span", { text: `· ${periodLabel}` });
  const periodRangeEl = createElement("span", {
    className: "text-[0.7rem] text-slate-400",
    text: `· ${periodRangeText}`,
  });
  summaryRight.appendChild(projectsCountEl);
  summaryRight.appendChild(periodEl);
  summaryRight.appendChild(periodRangeEl);
  leadsInner.appendChild(summaryRight);
  leadsRow.appendChild(leadsInner);
  wrap.appendChild(leadsRow);

  const statsRow = createElement("div", {
    className: "grid grid-cols-2 lg:grid-cols-4 gap-3 min-w-0 portfolio-details-stats",
  });
  statItemsAll.forEach((item) => {
    const cell = createElement("div", {
      className: "rounded-none bg-white border border-slate-200/80 min-w-0 overflow-hidden",
    });
    cell.appendChild(renderOneStat(item, true));
    statsRow.appendChild(cell);
  });

  const chartsRow = createElement("div", {
    className: "grid grid-cols-1 lg:grid-cols-2 gap-3 w-full items-stretch portfolio-details-charts",
  });

  const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const chartCard = createElement("div", {
    className: "rounded-none bg-white border border-slate-200/80 p-6 min-w-0 max-w-3xl flex flex-col",
  });
  const chartTitle = createElement("h3", { className: "text-base font-semibold text-slate-800 tracking-tight border-b border-slate-100 pb-2 mb-3", text: "Monthly Revenue" });
  chartCard.appendChild(chartTitle);
  const yMax = Math.max(1, ...revenueByMonth);
  const chartWidth = 480;
  const chartHeight = 200;
  const padLeft = 52;
  const padRight = 16;
  const padTop = 8;
  const padBottom = 28;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;
  const barGap = 6;
  const nMonths = forecastMonths.length;
  const barWidth = (innerW - barGap * (nMonths - 1)) / nMonths;

  const chartWrap = createElement("div", { className: "relative w-full overflow-hidden aspect-[480/200] flex-1 min-h-0" });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "w-full h-full");
  svg.setAttribute("viewBox", `0 0 ${chartWidth} ${chartHeight}`);
  svg.setAttribute("preserveAspectRatio", "xMinYMid meet");

  const yTicks = 4;
  for (let i = 0; i <= yTicks; i++) {
    const val = (yMax / yTicks) * i;
    const y = padTop + innerH - (innerH * val) / yMax;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", String(padLeft));
    line.setAttribute("x2", String(chartWidth - padRight));
    line.setAttribute("y1", String(y));
    line.setAttribute("y2", String(y));
    line.setAttribute("stroke", "#e2e8f0");
    line.setAttribute("stroke-dasharray", "4 2");
    line.setAttribute("stroke-width", "0.5");
    svg.appendChild(line);
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(padLeft - 6));
    label.setAttribute("y", String(y + 3));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("class", "text-[0.55rem] fill-slate-500");
    label.textContent = val >= 1000 ? `$${(val / 1000).toFixed(0)}K` : "$0";
    svg.appendChild(label);
  }

  const tooltip = createElement("div", {
    className:
      "absolute z-10 py-3 px-4 rounded-lg bg-white border border-slate-200 pointer-events-none hidden text-left min-w-[140px] max-w-[220px]",
  });
  const tooltipLabel = createElement("div", { className: "text-xs text-slate-500 font-normal mb-1" });
  tooltipLabel.textContent = "Revenue";
  const tooltipAmount = createElement("div", { className: "text-lg font-bold text-slate-800" });
  const tooltipBreakdown = createElement("div", { className: "mt-2 pt-2 border-t border-slate-200 space-y-0.5" });
  tooltip.appendChild(tooltipLabel);
  tooltip.appendChild(tooltipAmount);
  tooltip.appendChild(tooltipBreakdown);
  revenueByMonth.forEach((val, i) => {
    const x = padLeft + i * (barWidth + barGap) + barGap / 2;
    const barHeight = yMax > 0 ? (val / yMax) * innerH : 0;
    const y = padTop + innerH - barHeight;
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", String(x));
    rect.setAttribute("y", String(y));
    rect.setAttribute("width", String(barWidth));
    rect.setAttribute("height", String(Math.max(0, barHeight)));
    rect.setAttribute("rx", "0");
    rect.setAttribute("ry", "0");
    rect.setAttribute("class", "fill-slate-200 transition-colors cursor-pointer hover:fill-indigo-600");
    rect.setAttribute("data-month-index", String(i));
    rect.addEventListener("mouseenter", () => {
      rect.classList.remove("fill-slate-200");
      rect.classList.add("fill-indigo-600");
      tooltipAmount.textContent = formatCurrency(val);
      tooltipBreakdown.innerHTML = "";
      revenueByMonthByProject[i].forEach((projRev, projIdx) => {
        if (projRev <= 0) return;
        const line = createElement("div", { className: "flex items-center gap-2 text-xs text-slate-600" });
        const bullet = createElement("span", { className: "shrink-0 w-1.5 h-1.5 rounded-full bg-indigo-600" });
        line.appendChild(bullet);
        line.appendChild(document.createTextNode(`${related[projIdx]?.name ?? "Project"}: ${formatCurrency(projRev)}`));
        tooltipBreakdown.appendChild(line);
      });
      tooltip.classList.remove("hidden");
      const rx = x + barWidth / 2;
      tooltip.style.left = `${(rx / chartWidth) * 100}%`;
      tooltip.style.top = "4px";
      tooltip.style.transform = "translateX(-50%)";
    });
    rect.addEventListener("mouseleave", () => {
      rect.classList.add("fill-slate-200");
      rect.classList.remove("fill-indigo-600");
      tooltip.classList.add("hidden");
    });
    svg.appendChild(rect);
  });

  forecastMonths.forEach((monthStr, i) => {
    const monthIdx = Number(monthStr.split("-")[1]) - 1;
    const x = padLeft + i * (barWidth + barGap) + barGap / 2 + barWidth / 2;
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(x));
    label.setAttribute("y", String(chartHeight - 4));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("class", "text-[0.55rem] fill-slate-500");
    label.textContent = monthLabels[monthIdx];
    svg.appendChild(label);
  });

  chartWrap.appendChild(svg);
  chartWrap.appendChild(tooltip);
  chartCard.appendChild(chartWrap);

  chartsRow.appendChild(chartCard);

  const lineMax = Math.max(1, ...revenueByMonth, ...costByMonth);
  const baseY = chartHeight - padBottom;
  const linePadLeft = 62;
  const lineInnerW = chartWidth - linePadLeft - padRight;
  const lineBarWidth = (lineInnerW - barGap * (nMonths - 1)) / nMonths;
  const getXLine = (i: number) => linePadLeft + i * (lineBarWidth + barGap) + barGap / 2 + lineBarWidth / 2;
  const getY = (v: number) => baseY - (v / lineMax) * innerH;
  const lineChartCard = createElement("div", {
    className: "rounded-none bg-white border border-slate-200/80 p-6 min-w-0 max-w-3xl flex flex-col",
  });
  const lineChartTitle = createElement("h3", { className: "text-base font-semibold text-slate-800 tracking-tight border-b border-slate-100 pb-2 mb-3", text: "Revenue vs Cost" });
  lineChartCard.appendChild(lineChartTitle);
  const lineChartWrap = createElement("div", { className: "relative w-full overflow-hidden aspect-[480/200] flex-1 min-h-0" });
  const lineSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  lineSvg.setAttribute("class", "w-full h-full");
  lineSvg.setAttribute("viewBox", `0 0 ${chartWidth} ${chartHeight}`);
  lineSvg.setAttribute("preserveAspectRatio", "xMinYMid meet");
  function smoothPathD(yValues: number[]): string {
    const pts = Array.from({ length: nMonths }, (_, i) => ({ x: getXLine(i), y: getY(yValues[i]) }));
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? pts[i + 1];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
    }
    return d;
  }
  const revPathD = smoothPathD(revenueByMonth);
  const costPathD = smoothPathD(costByMonth);
  const revPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  revPath.setAttribute("d", revPathD);
  revPath.setAttribute("fill", "none");
  revPath.setAttribute("stroke", "#4f46e5");
  revPath.setAttribute("stroke-width", "2");
  revPath.setAttribute("stroke-linecap", "round");
  revPath.setAttribute("stroke-linejoin", "round");
  lineSvg.appendChild(revPath);
  const costPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  costPath.setAttribute("d", costPathD);
  costPath.setAttribute("fill", "none");
  costPath.setAttribute("stroke", "#94a3b8");
  costPath.setAttribute("stroke-width", "2");
  costPath.setAttribute("stroke-linecap", "round");
  costPath.setAttribute("stroke-linejoin", "round");
  lineSvg.appendChild(costPath);
  forecastMonths.forEach((monthStr, i) => {
    const x = getXLine(i);
    const monthIdx = Number(monthStr.split("-")[1]) - 1;
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", String(x));
    label.setAttribute("y", String(chartHeight - 4));
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("class", "text-[0.55rem] fill-slate-500");
    label.textContent = monthLabels[monthIdx];
    lineSvg.appendChild(label);
  });
  const lineYStep = innerH / 5;
  for (let g = 0; g <= 5; g++) {
    const val = (lineMax * (5 - g)) / 5;
    const y = padTop + g * lineYStep;
    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("x", String(linePadLeft - 6));
    t.setAttribute("y", String(y + 3));
    t.setAttribute("text-anchor", "end");
    t.setAttribute("class", "text-[0.55rem] fill-slate-500");
    t.textContent = formatCurrency(val);
    lineSvg.appendChild(t);
  }
  const lineTooltip = createElement("div", {
    className: "absolute z-10 py-3 px-4 rounded-lg bg-white border border-slate-200 pointer-events-none hidden text-left min-w-[140px]",
  });
  const lineTooltipTitle = createElement("div", { className: "text-xs font-medium text-slate-700 mb-1" });
  const lineTooltipRev = createElement("div", { className: "text-xs text-slate-600 flex items-center gap-1.5" });
  const lineTooltipCost = createElement("div", { className: "text-xs text-slate-600 flex items-center gap-1.5" });
  lineTooltipRev.innerHTML = '<span class="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span><span>Revenue: </span>';
  lineTooltipCost.innerHTML = '<span class="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span><span>Cost: </span>';
  lineTooltip.appendChild(lineTooltipTitle);
  lineTooltip.appendChild(lineTooltipRev);
  lineTooltip.appendChild(lineTooltipCost);
  forecastMonths.forEach((monthStr, i) => {
    const x = getXLine(i);
    const monthIdx = Number(monthStr.split("-")[1]) - 1;
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", String(x - (lineBarWidth + barGap) / 2));
    rect.setAttribute("y", String(padTop));
    rect.setAttribute("width", String(lineBarWidth + barGap));
    rect.setAttribute("height", String(innerH));
    rect.setAttribute("fill", "transparent");
    rect.setAttribute("class", "cursor-pointer");
    rect.addEventListener("mouseenter", () => {
      lineTooltipTitle.textContent = monthLabels[monthIdx];
      (lineTooltipRev.children[1] as HTMLElement).textContent = "Revenue: " + formatCurrency(revenueByMonth[i]);
      (lineTooltipCost.children[1] as HTMLElement).textContent = "Cost: " + formatCurrency(costByMonth[i]);
      lineTooltip.classList.remove("hidden");
      lineTooltip.style.left = `${(x / chartWidth) * 100}%`;
      lineTooltip.style.top = "4px";
      lineTooltip.style.transform = "translateX(-50%)";
    });
    rect.addEventListener("mouseleave", () => lineTooltip.classList.add("hidden"));
    lineSvg.appendChild(rect);
  });
  lineChartWrap.appendChild(lineSvg);
  lineChartWrap.appendChild(lineTooltip);
  const lineLegend = createElement("div", { className: "flex items-center justify-center gap-6 mt-3" });
  const legRev = createElement("div", { className: "flex items-center gap-1.5 text-xs text-slate-600" });
  legRev.innerHTML = '<span class="w-2.5 h-0.5 rounded bg-indigo-500"></span><span>Revenue</span>';
  const legCost = createElement("div", { className: "flex items-center gap-1.5 text-xs text-slate-600" });
  legCost.innerHTML = '<span class="w-2.5 h-0.5 rounded bg-slate-400"></span><span>Cost</span>';
  lineLegend.appendChild(legRev);
  lineLegend.appendChild(legCost);
  lineChartCard.appendChild(lineChartWrap);
  lineChartCard.appendChild(lineLegend);
  chartsRow.appendChild(lineChartCard);

  wrap.appendChild(statsRow);
  wrap.appendChild(chartsRow);

  const today = new Date().toISOString().slice(0, 10);
  const projectRows = related.map((proj) => {
    const rev = revenueByProject.find((r) => r.projectId === proj.id)?.revenue ?? 0;
    const cost = costByProject.find((c) => c.projectId === proj.id)?.cost ?? 0;
    const margin = rev > 0 ? (((rev - cost) / rev) * 100).toFixed(1) + "%" : "—";
    const roi = cost > 0 ? (((rev - cost) / cost) * 100).toFixed(1) + "%" : "—";
    const sowActive = !proj.sowEndDate || proj.sowEndDate >= today;
    const sowStatus = sowActive ? "Active" : "Ended";
    return { proj, rev, cost, margin, roi, sowStatus, sowActive };
  });

  const sortKey = portfolioProjectsSortKey;
  const sortDir = portfolioProjectsSortDir;
  const sortedRows = [...projectRows].sort((a, b) => {
    let cmp = 0;
    if (sortKey === "name") cmp = a.proj.name.localeCompare(b.proj.name);
    else if (sortKey === "funding") cmp = (a.proj.funding ?? "").localeCompare(b.proj.funding ?? "");
    else if (sortKey === "revenue") cmp = a.rev - b.rev;
    else if (sortKey === "cost") cmp = a.cost - b.cost;
    else if (sortKey === "margin") cmp = (a.rev > 0 ? (a.rev - a.cost) / a.rev : 0) - (b.rev > 0 ? (b.rev - b.cost) / b.rev : 0);
    else if (sortKey === "roi") cmp = (a.cost > 0 ? (a.rev - a.cost) / a.cost : 0) - (b.cost > 0 ? (b.rev - b.cost) / b.cost : 0);
    else if (sortKey === "sowEndDate") {
      const da = a.proj.sowEndDate ?? "";
      const db = b.proj.sowEndDate ?? "";
      cmp = da.localeCompare(db);
    } else cmp = (a.sowActive === b.sowActive ? 0 : a.sowActive ? -1 : 1);
    return sortDir === "asc" ? cmp : -cmp;
  });
  const totalProjects = sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalProjects / PROJECTS_PAGE_SIZE));
  const page = Math.min(portfolioProjectsPage, totalPages - 1);
  const start = page * PROJECTS_PAGE_SIZE;
  const pageRows = sortedRows.slice(start, start + PROJECTS_PAGE_SIZE);

  const tableSection = createElement("div", { className: "min-w-0 flex flex-col gap-4 h-full portfolio-details-table" });
  const tableTitle = createElement("h3", { className: "text-lg font-bold text-slate-800", text: "Projects" });
  tableSection.appendChild(tableTitle);

  const tableWrap = createElement("div", {
    className: "overflow-x-auto rounded-box border border-slate-200 bg-white flex-1 min-h-0",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const cellClass = "text-xs text-slate-500 py-1.5";
  const headerCols: { key: typeof sortKey; label: string }[] = [
    { key: "name", label: "Project" },
    { key: "funding", label: "Funding" },
    { key: "revenue", label: "Revenue" },
    { key: "cost", label: "Cost" },
    { key: "margin", label: "Margen" },
    { key: "roi", label: "ROI" },
    { key: "sowEndDate", label: "SOW End Date" },
    { key: "sow", label: "SOW Status" },
  ];
  function makeSortIcon(isActive: boolean, direction: "asc" | "desc"): SVGElement {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "w-3 h-3 shrink-0 text-slate-500");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    if (!isActive) {
      svg.innerHTML = '<line x1="6" y1="8" x2="18" y2="8"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="16" x2="18" y2="16"/>';
    } else if (direction === "asc") {
      svg.innerHTML = '<path d="M12 5v14M7 10l5-5 5 5"/>';
    } else {
      svg.innerHTML = '<path d="M12 19V5M7 14l5 5 5-5"/>';
    }
    return svg;
  }
  headerCols.forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5";
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeSortIcon(sortKey === key, sortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      portfolioProjectsSortKey = key;
      portfolioProjectsSortDir = sortKey === key && sortDir === "asc" ? "desc" : "asc";
      portfolioProjectsPage = 0;
      render();
    });
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);
  const tbody = document.createElement("tbody");
  pageRows.forEach(({ proj, rev, cost, margin, roi, sowStatus, sowActive }) => {
    const tr = document.createElement("tr");
    tr.className = "border-slate-100";
    const nameTd = document.createElement("td");
    nameTd.className = cellClass;
    const nameBtn = createElement("button", {
      type: "button",
      className: "font-medium text-slate-700 hover:text-indigo-600 hover:underline text-left cursor-pointer border-0 bg-transparent shadow-none outline-none min-h-0 h-auto p-0",
      text: proj.name,
    }) as HTMLButtonElement;
    nameBtn.addEventListener("click", () => {
      selectedProjectId = proj.id;
      selectedPortfolioId = proj.portfolioId;
      activeSection = "project-details";
      render();
    });
    nameTd.appendChild(nameBtn);
    tr.appendChild(nameTd);
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: proj.funding ?? "—" }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: formatCurrency(rev) }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: formatCurrency(cost) }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: margin }));
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: roi }));
    const statusTd = document.createElement("td");
    statusTd.className = "py-1.5";
    const statusWrap = document.createElement("span");
    statusWrap.className = "inline-flex items-center gap-1.5";
    const statusDot = document.createElement("span");
    statusDot.className = `shrink-0 w-1.5 h-1.5 rounded-full ${sowActive ? "bg-emerald-500" : "bg-slate-400"}`;
    const statusLabel = createElement("span", { className: `${cellClass} ${sowActive ? "text-emerald-700" : "text-slate-500"}`, text: sowStatus });
    statusWrap.appendChild(statusDot);
    statusWrap.appendChild(statusLabel);
    statusTd.appendChild(statusWrap);
    tr.appendChild(createElement("td", { className: cellClass + " text-slate-600", text: proj.sowEndDate ?? "—" }));
    tr.appendChild(statusTd);
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  tableWrap.appendChild(table);
  tableSection.appendChild(tableWrap);

  const paginationBar = createElement("div", {
    className: "flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 portfolio-details-pagination",
  });
  paginationBar.appendChild(
    createElement("span", {
      text: totalProjects === 0 ? "Showing 0 of 0" : `Showing ${start + 1}-${Math.min(start + PROJECTS_PAGE_SIZE, totalProjects)} of ${totalProjects}`,
    }),
  );
  const navWrap = createElement("div", { className: "flex items-center gap-1" });
  const prevBtn = createElement("button", { type: "button", className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors", text: "‹" }) as HTMLButtonElement;
  prevBtn.disabled = page <= 0;
  prevBtn.addEventListener("click", () => {
    if (page > 0) {
      portfolioProjectsPage = page - 1;
      render();
    }
  });
  const nextBtn = createElement("button", { type: "button", className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors", text: "›" }) as HTMLButtonElement;
  nextBtn.disabled = page >= totalPages - 1 || totalProjects === 0;
  nextBtn.addEventListener("click", () => {
    if (page < totalPages - 1) {
      portfolioProjectsPage = page + 1;
      render();
    }
  });
  navWrap.appendChild(prevBtn);
  navWrap.appendChild(nextBtn);
  paginationBar.appendChild(navWrap);
  tableSection.appendChild(paginationBar);

  const treemapAndTeamRow = createElement("div", {
    className: "grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-6 min-w-0 items-stretch portfolio-details-treemap-team",
  });
  const totalRev = revenueByProject.reduce((s, r) => s + r.revenue, 0);
  const treemapItems = related
    .map((proj) => ({
      proj,
      revenue: revenueByProject.find((r) => r.projectId === proj.id)?.revenue ?? 0,
    }))
    .filter((x) => x.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .map(({ proj, revenue }) => ({
      proj,
      revenue,
      share: totalRev > 0 ? revenue / totalRev : 0,
    }));

  if (treemapItems.length > 0) {
    const treemapSection = createElement("div", { className: "min-w-0 flex flex-col h-full" });
    const treemapWrap = createElement("div", { className: "relative overflow-hidden rounded-box border border-slate-200 bg-white p-4 flex-1 min-h-0 flex flex-col" });
    treemapWrap.appendChild(createElement("h3", { className: "text-base font-semibold text-slate-800 tracking-tight border-b border-slate-100 pb-2 mb-3", text: "Revenue by project" }));
    const tw = 480;
    const th = 260;
    const pad = 10;
    const innerW = tw - pad * 2;
    const innerH = th - pad * 2;
    type TreemapItemWithIndex = (typeof treemapItems)[0] & { index: number };
    type TreemapCell = { x: number; y: number; w: number; h: number; item: TreemapItemWithIndex };
    const rects: TreemapCell[] = [];
    const itemsWithIndex: TreemapItemWithIndex[] = treemapItems.map((item, index) => ({ ...item, index }));
    function layoutRects(items: TreemapItemWithIndex[], x: number, y: number, w: number, h: number, splitHorizontal: boolean) {
      if (items.length === 0) return;
      if (items.length === 1) {
        rects.push({ x, y, w, h, item: items[0] });
        return;
      }
      const total = items.reduce((s, i) => s + i.share, 0);
      if (total <= 0) return;
      let bestK = 0;
      let leftSum = items[0].share;
      let rightSum = total - leftSum;
      let bestDiff = Math.abs(leftSum - rightSum);
      for (let k = 1; k < items.length - 1; k++) {
        leftSum += items[k].share;
        rightSum -= items[k].share;
        const diff = Math.abs(leftSum - rightSum);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestK = k;
        }
      }
      const left = items.slice(0, bestK + 1);
      const right = items.slice(bestK + 1);
      const leftTotal = left.reduce((s, i) => s + i.share, 0);
      const rightTotal = right.reduce((s, i) => s + i.share, 0);
      const sum = leftTotal + rightTotal;
      if (splitHorizontal) {
        const leftW = Math.max(0, w * (leftTotal / sum));
        const rightW = Math.max(0, w - leftW);
        layoutRects(left, x, y, leftW, h, false);
        layoutRects(right, x + leftW, y, rightW, h, false);
      } else {
        const leftH = Math.max(0, h * (leftTotal / sum));
        const rightH = Math.max(0, h - leftH);
        layoutRects(left, x, y, w, leftH, true);
        layoutRects(right, x, y + leftH, w, rightH, true);
      }
    }
    layoutRects(itemsWithIndex, pad, pad, innerW, innerH, true);
    const treemapTooltip = createElement("div", {
      className: "absolute z-10 py-3 px-4 rounded-lg bg-white border border-slate-200 pointer-events-none hidden text-left min-w-[140px]",
    });
    const treemapTooltipTitleRow = createElement("div", { className: "flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1" });
    const treemapTooltipColor = createElement("span", { className: "w-2 h-2 rounded-full shrink-0" });
    const treemapTooltipName = createElement("span");
    treemapTooltipTitleRow.appendChild(treemapTooltipColor);
    treemapTooltipTitleRow.appendChild(treemapTooltipName);
    const treemapTooltipPct = createElement("div", { className: "text-xs text-slate-600" });
    treemapTooltip.appendChild(treemapTooltipTitleRow);
    treemapTooltip.appendChild(treemapTooltipPct);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${tw} ${th}`);
    svg.setAttribute("class", "w-full max-w-2xl flex-1 min-h-0 mx-auto");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    const treemapPalette = ["#93c5fd", "#c4b5fd", "#f9a8d4", "#fdba74", "#86efac", "#fde047", "#cbd5e1"];
    const rx = 8;
    rects.forEach((r) => {
      const item = r.item;
      const idx = item.index ?? 0;
      const blockColor = treemapPalette[idx % treemapPalette.length];
      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", String(r.x + 2));
      rect.setAttribute("y", String(r.y + 2));
      rect.setAttribute("width", String(Math.max(0, r.w - 4)));
      rect.setAttribute("height", String(Math.max(0, r.h - 4)));
      rect.setAttribute("rx", String(Math.min(rx, (Math.min(r.w, r.h) - 4) / 2)));
      rect.setAttribute("ry", String(Math.min(rx, (Math.min(r.w, r.h) - 4) / 2)));
      rect.setAttribute("fill", blockColor);
      rect.setAttribute("class", "opacity-95 hover:opacity-100 transition-opacity cursor-default");
      const pct = (item.share * 100).toFixed(1);
      rect.addEventListener("mouseenter", () => {
        treemapTooltipColor.style.backgroundColor = blockColor;
        treemapTooltipName.textContent = item.proj.name;
        treemapTooltipPct.textContent = `${pct}% of revenue`;
        treemapTooltip.classList.remove("hidden");
        const centerPct = ((r.x + r.w / 2) / tw) * 100;
        treemapTooltip.style.left = `${centerPct}%`;
        treemapTooltip.style.top = "8px";
        treemapTooltip.style.transform = "translateX(-50%)";
      });
      rect.addEventListener("mouseleave", () => treemapTooltip.classList.add("hidden"));
      svg.appendChild(rect);
      if (r.w > 44 && r.h > 28) {
        const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
        label.setAttribute("x", String(r.x + r.w / 2));
        label.setAttribute("y", String(r.y + r.h / 2));
        label.setAttribute("text-anchor", "middle");
        label.setAttribute("dominant-baseline", "middle");
        label.setAttribute("class", "fill-white text-[0.65rem] font-semibold pointer-events-none");
        label.setAttribute("fill", "white");
        label.textContent = item.proj.name;
        svg.appendChild(label);
      }
    });
    treemapWrap.appendChild(svg);
    treemapWrap.appendChild(treemapTooltip);
    treemapSection.appendChild(treemapWrap);
    treemapAndTeamRow.appendChild(treemapSection);
  }

  // Members active in the selected period (assignment overlaps at least one forecast month)
  const membersInPeriod = members.filter((m) =>
    forecastMonths.some((monthStr) => isMonthInAssignment(m, monthStr)),
  );

  // Per role: count each person once (same person in multiple projects = 1), only for period-active members
  const roleMap = new Map<string, { personProjects: Map<string, string[]> }>();
  membersInPeriod.forEach((m) => {
    const proj = related.find((p) => p.id === m.projectId);
    const projectName = proj?.name ?? "—";
    const role = m.mercerRole?.trim() || "—";
    const nameKey = m.employeeName?.trim() || "—";
    if (!roleMap.has(role)) roleMap.set(role, { personProjects: new Map() });
    const personProjects = roleMap.get(role)!.personProjects;
    if (!personProjects.has(nameKey)) personProjects.set(nameKey, []);
    const projects = personProjects.get(nameKey)!;
    if (!projects.includes(projectName)) projects.push(projectName);
  });
  const roleGroups = Array.from(roleMap.entries())
    .map(([role, data]) => ({
      role,
      count: data.personProjects.size,
      people: Array.from(data.personProjects.entries()).map(([name, projects]) => ({
        name,
        projectName: projects.length > 1 ? `${projects[0]} (+${projects.length - 1})` : projects[0],
      })),
    }))
    .sort((a, b) => b.count - a.count);

  if (roleGroups.length > 0) {
    const totalPeople = roleGroups.reduce((s, g) => s + g.count, 0);
    const teamByRoleSection = createElement("div", { className: "min-w-0 flex flex-col" });
    const chartCard = createElement("div", {
      className: "relative rounded-box border border-slate-200 bg-white p-4 flex flex-col justify-center",
    });
    const chartInner = createElement("div", { className: "w-full max-w-lg flex flex-col" });
    const titleRow = createElement("div", { className: "flex justify-between items-center border-b border-slate-100 pb-2 mb-3" });
    titleRow.appendChild(createElement("h3", { className: "text-base font-semibold text-slate-800 tracking-tight m-0", text: "Team by Role" }));
    const totalBadge = createElement("span", { className: "inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600" });
    totalBadge.appendChild(document.createTextNode("Total: "));
    const totalNum = createElement("span", { className: "font-semibold tabular-nums text-slate-800", text: String(totalPeople) });
    totalBadge.appendChild(totalNum);
    titleRow.appendChild(totalBadge);
    chartInner.appendChild(titleRow);
    chartCard.appendChild(chartInner);
    const roleTooltip = createElement("div", {
      className: "absolute z-10 py-3 px-4 rounded-lg bg-white border border-slate-200 pointer-events-none hidden text-left min-w-[160px] max-w-[240px]",
    });
    const roleTooltipTitle = createElement("div", { className: "text-xs font-medium text-slate-700 mb-1" });
    const roleTooltipTotal = createElement("div", { className: "text-xs text-slate-600 mb-2" });
    const roleTooltipPeople = createElement("div", { className: "text-xs text-slate-600 space-y-0.5" });
    roleTooltip.appendChild(roleTooltipTitle);
    roleTooltip.appendChild(roleTooltipTotal);
    roleTooltip.appendChild(roleTooltipPeople);
    const maxCount = Math.max(1, ...roleGroups.map((g) => g.count));
    const chartW = 400;
    const chartH = Math.max(120, roleGroups.length * 36);
    const barPad = 12;
    const barH = 28;
    const barMaxW = chartW - barPad * 2;
    const barX = barPad;
    const barColors = ["#93c5fd", "#c4b5fd", "#86efac", "#fdba74", "#f9a8d4", "#cbd5e1"];
    const barChartSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    barChartSvg.setAttribute("viewBox", `0 0 ${chartW} ${chartH}`);
    barChartSvg.setAttribute("class", "w-full max-w-lg");
    barChartSvg.setAttribute("preserveAspectRatio", "xMinYMid meet");
    roleGroups.forEach((g, i) => {
      const y = barPad + i * (barH + 6);
      const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
      const bgBar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      bgBar.setAttribute("x", String(barX));
      bgBar.setAttribute("y", String(y));
      bgBar.setAttribute("width", String(barMaxW));
      bgBar.setAttribute("height", String(barH));
      bgBar.setAttribute("rx", "6");
      bgBar.setAttribute("ry", "6");
      bgBar.setAttribute("fill", "#f1f5f9");
      group.appendChild(bgBar);
      const barWidth = maxCount > 0 ? (g.count / maxCount) * barMaxW : 0;
      if (barWidth >= 4) {
        const fillBar = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        fillBar.setAttribute("x", String(barX));
        fillBar.setAttribute("y", String(y + 2));
        fillBar.setAttribute("width", String(barWidth));
        fillBar.setAttribute("height", String(barH - 4));
        fillBar.setAttribute("rx", "4");
        fillBar.setAttribute("ry", "4");
        fillBar.setAttribute("fill", barColors[i % barColors.length]);
        group.appendChild(fillBar);
      }
      const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
      label.setAttribute("x", String(barX + 10));
      label.setAttribute("y", String(y + barH / 2));
      label.setAttribute("text-anchor", "start");
      label.setAttribute("dominant-baseline", "middle");
      label.setAttribute("class", "text-[0.6rem] font-medium fill-slate-700 pointer-events-none");
      label.setAttribute("fill", "#334155");
      label.textContent = g.role;
      group.appendChild(label);
      const pct = totalPeople > 0 ? Math.round((g.count / totalPeople) * 100) : 0;
      const pctText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      pctText.setAttribute("x", String(barX + barMaxW - 8));
      pctText.setAttribute("y", String(y + barH / 2));
      pctText.setAttribute("text-anchor", "end");
      pctText.setAttribute("dominant-baseline", "middle");
      pctText.setAttribute("class", "text-[0.6rem] font-medium fill-slate-600 pointer-events-none");
      pctText.setAttribute("fill", "#475569");
      pctText.textContent = `${pct}%`;
      group.appendChild(pctText);
      const hitRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      hitRect.setAttribute("x", String(0));
      hitRect.setAttribute("y", String(y - 2));
      hitRect.setAttribute("width", String(chartW));
      hitRect.setAttribute("height", String(barH + 4));
      hitRect.setAttribute("fill", "transparent");
      hitRect.setAttribute("class", "cursor-pointer");
      group.appendChild(hitRect);
      const barColor = barColors[i % barColors.length];
      hitRect.addEventListener("mouseenter", () => {
        roleTooltipTitle.textContent = g.role;
        roleTooltipTotal.textContent = `Total: ${g.count}`;
        roleTooltipPeople.innerHTML = "";
        g.people.forEach((p) => {
          const line = createElement("div", { className: "flex items-center gap-2 text-slate-600" });
          const bullet = createElement("span", { className: "shrink-0 w-1.5 h-1.5 rounded-full" });
          bullet.style.backgroundColor = barColor;
          line.appendChild(bullet);
          line.appendChild(document.createTextNode(p.name));
          roleTooltipPeople.appendChild(line);
        });
        roleTooltip.classList.remove("hidden");
        const centerPct = ((barX + barMaxW / 2) / chartW) * 100;
        roleTooltip.style.left = `${centerPct}%`;
        roleTooltip.style.top = "8px";
        roleTooltip.style.transform = "translateX(-50%)";
      });
      hitRect.addEventListener("mouseleave", () => roleTooltip.classList.add("hidden"));
      barChartSvg.appendChild(group);
    });
    chartInner.appendChild(barChartSvg);
    chartCard.appendChild(roleTooltip);
    teamByRoleSection.appendChild(chartCard);
    treemapAndTeamRow.appendChild(teamByRoleSection);
  }

  if (treemapAndTeamRow.childNodes.length > 0) wrap.appendChild(treemapAndTeamRow);
  wrap.appendChild(tableSection);

  return wrap;
}

function renderHelpLinksSection(): HTMLElement {
  const section = createElement("section");

  function createHelpCell(text: string, className?: string): HTMLTableCellElement {
    const td = document.createElement("td");
    td.textContent = text;
    td.className = TD_BASE + (className ? " " + className : "");
    return td;
  }

  const headerRow = createElement("div", {
    className: "flex flex-row items-start justify-end gap-3 mt-[-1.5rem] mb-1",
  });
  const addBtn = createElement("button", {
    className: BTN_PRIMARY_SM,
    text: "Add",
  }) as HTMLButtonElement;
  addBtn.type = "button";
  headerRow.appendChild(addBtn);
  section.appendChild(headerRow);

  function openLinkModal(existing?: UsefulLink) {
    const overlay = createModalOverlay();
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());

    const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
    const modalTitle = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: existing ? "Edit link" : "Add link",
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";

    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);

    const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
    modal.appendChild(separator);

    const rowClass = "flex items-center gap-3 w-full";
    const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-24";
    const inputClass =
      "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

    const modalBody = createElement("div", { className: "mt-2" });
    const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;

    const nameGroup = createElement("div", { className: rowClass });
    const nameLabel = createElement("label", { className: labelClass, text: "Name" }) as HTMLLabelElement;
    nameLabel.htmlFor = "modal-help-name";
    const nameInput = createElement("input") as HTMLInputElement;
    nameInput.id = "modal-help-name";
    nameInput.name = "name";
    nameInput.autocomplete = "off";
    nameInput.className = inputClass;
    nameInput.type = "text";
    nameInput.placeholder = "";
    nameInput.value = existing?.name ?? "";
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    const urlGroup = createElement("div", { className: rowClass });
    const urlLabel = createElement("label", { className: labelClass, text: "URL" }) as HTMLLabelElement;
    urlLabel.htmlFor = "modal-help-url";
    const urlInput = createElement("input") as HTMLInputElement;
    urlInput.id = "modal-help-url";
    urlInput.name = "url";
    urlInput.autocomplete = "off";
    urlInput.className = inputClass;
    urlInput.type = "text";
    urlInput.placeholder = "";
    urlInput.value = existing?.url ?? "";
    urlGroup.appendChild(urlLabel);
    urlGroup.appendChild(urlInput);

    const formActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
    const cancelBtn = createElement("button", {
      className: BTN_GHOST_SM,
      text: "Cancel",
    }) as HTMLButtonElement;
    cancelBtn.type = "button";
    const submitBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: existing ? "Save" : "Add",
    }) as HTMLButtonElement;
    submitBtn.type = "submit";
    formActions.appendChild(cancelBtn);
    formActions.appendChild(submitBtn);

    form.appendChild(nameGroup);
    form.appendChild(urlGroup);
    form.appendChild(formActions);
    modal.appendChild(form);
    overlay.appendChild(modal);

    function closeModal() {
      overlay.remove();
    }
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeModal();
    });
    closeBtn.addEventListener("click", closeModal);
    cancelBtn.addEventListener("click", closeModal);

    async function doSave() {
      const name = nameInput.value.trim() || urlInput.value.trim() || "Untitled";
      const url = urlInput.value.trim();
      if (!url) {
        alert("Please enter a URL.");
        return;
      }

      if (existing) {
        if (supabase) {
          const { error } = await supabase
            .from("useful_links")
            .update({ name: name || null, url })
            .eq("id", existing.id);
          if (error) {
            alert(`Could not update link: ${error.message}`);
            return;
          }
        }
        const idx = usefulLinks.findIndex((l) => l.id === existing.id);
        if (idx >= 0) {
          usefulLinks[idx] = { ...usefulLinks[idx], name, url };
        }
      } else {
        if (supabase) {
          const { data, error } = await supabase
            .from("useful_links")
            .insert({ name: name || null, url })
            .select("id")
            .single();
          if (error) {
            alert(`Could not add link: ${error.message}`);
            return;
          }
          const insertedId = data?.id != null ? Number((data as { id: number }).id) : null;
          if (insertedId != null) {
            usefulLinks.push({ id: insertedId, name, url });
          }
        } else {
          const newId = Math.max(0, ...usefulLinks.map((l) => l.id)) + 1;
          usefulLinks.push({ id: newId, name, url });
        }
      }

      closeModal();
      render();
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      void doSave();
    });

    document.body.appendChild(overlay);
    nameInput.focus();
  }

  addBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openLinkModal();
  }, true);

  const tableWrapper = createElement("div", {
    className: "mt-10 overflow-x-auto rounded-box border border-slate-200 bg-white",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";

  const sortKey = linksSortKey;
  const sortDir = linksSortDir;

  const thead = document.createElement("thead");
  const headerRowHelp = document.createElement("tr");
  const headerCols: { key: typeof linksSortKey; label: string }[] = [
    { key: "name", label: "Name" },
    { key: "url", label: "URL" },
  ];
  headerCols.forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className =
      "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5";
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(sortKey === key, sortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      linksSortKey = key;
      linksSortDir = sortKey === key && sortDir === "asc" ? "desc" : "asc";
      linksPage = 0;
      render();
    });
    headerRowHelp.appendChild(th);
  });
  const actionsTh = document.createElement("th");
  actionsTh.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
  actionsTh.textContent = "Actions";
  headerRowHelp.appendChild(actionsTh);
  thead.appendChild(headerRowHelp);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  const sortedLinks = [...usefulLinks].sort((a, b) => {
    let cmp = 0;
    if (linksSortKey === "name") cmp = (a.name ?? "").localeCompare(b.name ?? "");
    else cmp = (a.url ?? "").localeCompare(b.url ?? "");
    return linksSortDir === "asc" ? cmp : -cmp;
  });

  const total = sortedLinks.length;
  const maxPage = Math.max(1, Math.ceil(total / LINKS_PAGE_SIZE));
  if (linksPage >= maxPage) linksPage = Math.max(0, maxPage - 1);

  if (total === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 3;
    td.className = "text-xs text-slate-500 py-1.5";
    td.textContent = "No links yet. Use \"Add\" to create one.";
    tr.appendChild(td);
    tbody.appendChild(tr);
  } else {
    const startIndex = linksPage * LINKS_PAGE_SIZE;
    const pageItems = sortedLinks.slice(startIndex, startIndex + LINKS_PAGE_SIZE);

    pageItems.forEach((link) => {
      const tr = document.createElement("tr");
      tr.className = "border-slate-100";
      const cellClass = "text-xs text-slate-600 py-1.5";
      const nameTd = document.createElement("td");
      nameTd.className = cellClass;
      nameTd.textContent = link.name || "—";
      tr.appendChild(nameTd);
      const urlCell = document.createElement("td");
      urlCell.className = cellClass;
      const urlBtn = createElement("button", {
        className: "btn btn-ghost btn-xs p-0 min-h-0 h-auto text-xs font-normal text-slate-600 hover:text-slate-800 hover:bg-slate-100 border-0",
        text: link.url,
      }) as HTMLButtonElement;
      urlBtn.type = "button";
      urlBtn.addEventListener("click", () => {
        window.open(link.url, "_blank");
      });
      urlCell.appendChild(urlBtn);
      tr.appendChild(urlCell);
      const actionsTd = document.createElement("td");
      actionsTd.className = "py-1.5 text-center whitespace-nowrap";
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "flex items-center justify-center gap-2";
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      editBtn.setAttribute("aria-label", "Edit");
      const editSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      editSvg.setAttribute("class", "w-4 h-4");
      editSvg.setAttribute("viewBox", "0 0 24 24");
      editSvg.setAttribute("fill", "none");
      editSvg.setAttribute("stroke", "currentColor");
      editSvg.setAttribute("stroke-width", "2");
      editSvg.setAttribute("stroke-linecap", "round");
      editSvg.setAttribute("stroke-linejoin", "round");
      editSvg.innerHTML = "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z\"/>";
      editBtn.appendChild(editSvg);
      editBtn.addEventListener("click", () => openLinkModal(link));
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      deleteBtn.setAttribute("aria-label", "Delete");
      const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      trashSvg.setAttribute("class", "w-4 h-4");
      trashSvg.setAttribute("viewBox", "0 0 24 24");
      trashSvg.setAttribute("fill", "none");
      trashSvg.setAttribute("stroke", "currentColor");
      trashSvg.setAttribute("stroke-width", "2");
      trashSvg.setAttribute("stroke-linecap", "round");
      trashSvg.setAttribute("stroke-linejoin", "round");
      trashSvg.innerHTML = "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
      deleteBtn.appendChild(trashSvg);
      deleteBtn.addEventListener("click", async () => {
        if (supabase) {
          const { error } = await supabase.from("useful_links").delete().eq("id", link.id);
          if (error) {
            alert(`Could not delete link: ${error.message}`);
            return;
          }
        }
        usefulLinks = usefulLinks.filter((l) => l.id !== link.id);
        render();
      });
      actionsWrap.appendChild(editBtn);
      actionsWrap.appendChild(deleteBtn);
      actionsTd.appendChild(actionsWrap);
      tr.appendChild(actionsTd);
      tbody.appendChild(tr);
    });
  }

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  section.appendChild(tableWrapper);

  const pagerRow = createElement("div", {
    className: "flex items-center justify-between gap-2 mt-2 text-xs text-slate-500 flex-wrap",
  });
  const startIndex = total === 0 ? 0 : linksPage * LINKS_PAGE_SIZE + 1;
  const endIndex = total === 0 ? 0 : Math.min((linksPage + 1) * LINKS_PAGE_SIZE, total);
  const info = createElement("span", {
    className: "text-xs text-slate-500",
    text: total === 0 ? "No links" : `Showing ${startIndex}-${endIndex} of ${total}`,
  });
  pagerRow.appendChild(info);

  const pagerBtns = createElement("div", { className: "flex items-center gap-1" });
  const prevBtn = createElement("button", {
    className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
    text: "‹",
  }) as HTMLButtonElement;
  const nextBtn = createElement("button", {
    className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
    text: "›",
  }) as HTMLButtonElement;

  prevBtn.disabled = linksPage <= 0;
  nextBtn.disabled = linksPage >= maxPage - 1 || maxPage <= 1;

  prevBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (linksPage <= 0) return;
    linksPage -= 1;
    render();
  });
  nextBtn.addEventListener("click", (e) => {
    e.preventDefault();
    if (linksPage >= maxPage - 1) return;
    linksPage += 1;
    render();
  });

  pagerBtns.appendChild(prevBtn);
  pagerBtns.appendChild(nextBtn);
  pagerRow.appendChild(pagerBtns);
  section.appendChild(pagerRow);

  return section;
}


function renderProjectDetails(): HTMLElement {
  const wrap = createElement("div", { className: "flex flex-col gap-4" });

  if (selectedProjectId == null) {
    const emptyProse = createElement("div", { className: PROSE_CONTENT });
    emptyProse.appendChild(
      createElement("p", {
        className: "text-slate-500",
        text: "No project selected. Choose one from the Projects list or Portfolio details.",
      }),
    );
    wrap.appendChild(emptyProse);
    return wrap;
  }

  const project = projects.find((p) => p.id === selectedProjectId);

  function createCell(text: string, className?: string): HTMLTableCellElement {
    const td = document.createElement("td");
    td.textContent = text;
    td.className = TD_BASE + (className ? " " + className : "");
    return td;
  }
  function formatCurrency(n: number): string {
    if (n == null || Number.isNaN(n)) return "$0.00";
    const formatter = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return "$" + formatter.format(Number(n));
  }

  if (!project) {
    const emptyProse = createElement("div", { className: PROSE_CONTENT });
    emptyProse.appendChild(
      createElement("p", {
        className: "text-slate-500",
        text: "The selected project no longer exists.",
      }),
    );
    wrap.appendChild(emptyProse);
    return wrap;
  }

  // Tabs for project view
  const tabs = createElement("div", {
    className: "flex flex-wrap gap-0.5 border-b border-slate-200 mb-1.5 w-full pb-px",
  });
  const tabsConfig: { key: ProjectDetailsTabKey; label: string }[] = [
    { key: "details", label: "Project Details" },
    { key: "team", label: "Halo Resources" },
    { key: "financials", label: "Financials" },
    { key: "links", label: "Links" },
    { key: "files", label: "Files" },
  ];
  tabsConfig.forEach(({ key, label }) => {
    const isActive = activeProjectDetailsTab === key;
    const tabBtn = createElement("button", {
      className:
        "px-4 py-2 text-xs font-medium border-b-2 -mb-px transition-all duration-150 ease-out " +
        (isActive
          ? "border-indigo-500 text-indigo-600 bg-indigo-50/80 hover:bg-indigo-50"
          : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-100/80"),
      text: label,
    }) as HTMLButtonElement;
    tabBtn.type = "button";
    tabBtn.addEventListener("click", () => {
      activeProjectDetailsTab = key;
      render();
    });
    tabs.appendChild(tabBtn);
  });
  wrap.appendChild(tabs);

  if (activeProjectDetailsTab === "details") {
    const detailsBlock = createElement("div", {
      className: "mt-2 flex flex-col gap-4",
    });
    const nowForResources = new Date();
    const inProgressMonthStr = `${nowForResources.getFullYear()}-${String(nowForResources.getMonth() + 1).padStart(2, "0")}`;
    const allProjectMembers = projectTeamMembers.filter((m) => m.projectId === project.id);
    const projectMembers = allProjectMembers.filter((m) => isTeamMemberActiveInMonth(m, inProgressMonthStr));
    const resourcesRow = createElement("div", {
      className: "rounded-none bg-white border border-slate-200/80 p-4 min-w-0",
    });
    const resourcesScrollWrap = createElement("div", {
      className: "relative w-full",
    });
    const resourcesInner = createElement("div", {
      className:
        "flex flex-nowrap items-center gap-8 overflow-x-auto overflow-y-hidden scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
    });
    const resourceItem = (role: string, name: string) => {
      const div = createElement("div", { className: "flex items-center gap-2 shrink-0" });
      const iconWrap = createElement("div", {
        className: "shrink-0 w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 [&_svg]:w-4 [&_svg]:h-4",
      });
      const userSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      userSvg.setAttribute("fill", "none");
      userSvg.setAttribute("viewBox", "0 0 24 24");
      userSvg.setAttribute("stroke", "currentColor");
      userSvg.setAttribute("stroke-width", "1.5");
      userSvg.setAttribute("stroke-linecap", "round");
      userSvg.setAttribute("stroke-linejoin", "round");
      userSvg.innerHTML =
        "<path d=\"M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4 21v-2a4 4 0 014-4h3.5M20 21v-2a4 4 0 00-4-4h-3.5\"/>";
      iconWrap.appendChild(userSvg);
      div.appendChild(iconWrap);
      const textWrap = createElement("div", { className: "flex flex-col min-w-0" });
      textWrap.appendChild(createElement("span", { className: "text-[0.65rem] font-medium text-slate-500 uppercase tracking-wide", text: role || "—" }));
      textWrap.appendChild(createElement("span", { className: "text-sm font-medium text-slate-800 truncate", text: name || "—" }));
      div.appendChild(textWrap);
      return div;
    };
    if (projectMembers.length > 0) {
      const sortedByRole = [...projectMembers].sort((a, b) => {
        const roleA = (a.mercerRole ?? "").trim().toLowerCase();
        const roleB = (b.mercerRole ?? "").trim().toLowerCase();
        const cmp = roleA.localeCompare(roleB);
        if (cmp !== 0) return cmp;
        return (a.employeeName ?? "").localeCompare(b.employeeName ?? "");
      });
      sortedByRole.forEach((m) => {
        resourcesInner.appendChild(resourceItem(m.mercerRole?.trim() ?? "", m.employeeName?.trim() ?? ""));
      });
      const resourcesPrev = createElement("button", {
        type: "button",
        className:
          "btn btn-sm btn-circle btn-ghost absolute left-0 top-1/2 -translate-y-1/2 z-10 " +
          "bg-white/90 border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-600 invisible pointer-events-none",
      }) as HTMLButtonElement;
      const resourcesNext = createElement("button", {
        type: "button",
        className:
          "btn btn-sm btn-circle btn-ghost absolute right-0 top-1/2 -translate-y-1/2 z-10 " +
          "bg-white/90 border border-slate-200 shadow-sm hover:bg-slate-50 text-slate-600 invisible pointer-events-none",
      }) as HTMLButtonElement;
      const updateResourcesNavVisibility = () => {
        const needsScroll = resourcesInner.scrollWidth > resourcesInner.clientWidth;
        if (needsScroll) {
          resourcesPrev.classList.remove("invisible", "pointer-events-none");
          resourcesNext.classList.remove("invisible", "pointer-events-none");
        } else {
          resourcesPrev.classList.add("invisible", "pointer-events-none");
          resourcesNext.classList.add("invisible", "pointer-events-none");
        }
      };
      const resourcesChevron = (right: boolean) => {
        const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        s.setAttribute("class", "w-4 h-4");
        s.setAttribute("fill", "none");
        s.setAttribute("viewBox", "0 0 24 24");
        s.setAttribute("stroke", "currentColor");
        s.setAttribute("stroke-width", "2");
        s.innerHTML = right
          ? '<path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>'
          : '<path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5"/>';
        return s;
      };
      resourcesPrev.appendChild(resourcesChevron(false));
      resourcesNext.appendChild(resourcesChevron(true));
      resourcesPrev.addEventListener("click", () => {
        resourcesInner.scrollBy({ left: -220, behavior: "smooth" });
      });
      resourcesNext.addEventListener("click", () => {
        resourcesInner.scrollBy({ left: 220, behavior: "smooth" });
      });
      resourcesScrollWrap.appendChild(resourcesInner);
      resourcesScrollWrap.appendChild(resourcesPrev);
      resourcesScrollWrap.appendChild(resourcesNext);
      requestAnimationFrame(() => {
        updateResourcesNavVisibility();
        const ro = new ResizeObserver(() => updateResourcesNavVisibility());
        ro.observe(resourcesScrollWrap);
      });
    } else {
      const emptyMsg =
        allProjectMembers.length === 0
          ? "No team members yet. Add them in the Halo Resources tab."
          : `No resources with an active assignment in ${nowForResources.toLocaleString("en-US", { month: "long", year: "numeric" })}. Adjust assignment dates in Halo Resources if needed.`;
      resourcesInner.appendChild(createElement("p", { className: "text-sm text-slate-500", text: emptyMsg }));
      resourcesScrollWrap.appendChild(resourcesInner);
    }
    resourcesRow.appendChild(resourcesScrollWrap);
    detailsBlock.appendChild(resourcesRow);
    const isEditMode = projectDetailsEditMode;
    const sowEndRaw = project.sowEndDate;
    const today = new Date();
    const todayYMD = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate(),
    ).padStart(2, "0")}`;
    const isActive = sowEndRaw ? sowEndRaw >= todayYMD : false;
    let daysLabel = "—";
    if (sowEndRaw) {
      const endDate = new Date(sowEndRaw);
      const diffMs = endDate.getTime() - new Date(todayYMD).getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays > 0) {
        daysLabel = `${diffDays} day${diffDays === 1 ? "" : "s"} remaining`;
      } else if (diffDays === 0) {
        daysLabel = "Ends today";
      } else {
        const pastDays = Math.abs(diffDays);
        daysLabel = `Ended ${pastDays} day${pastDays === 1 ? "" : "s"} ago`;
      }
    }

    const detailsCard = createElement("div", {
      className: "rounded-box border border-slate-200 bg-white overflow-visible",
    });

    const shortFieldsGrid = createElement("div", {
      className: "relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-0 px-4 pt-2 pb-1 border-b border-slate-100 bg-white",
    });

    function addGridCell(label: string, valueContent: HTMLElement | DocumentFragment, colSpan?: number) {
      const cell = createElement("div", {
        className:
          "flex flex-row items-center gap-2 py-2 min-w-0 overflow-visible " +
          (colSpan === 2 ? "lg:col-span-2" : colSpan === 3 ? "lg:col-span-3" : ""),
      });
      cell.appendChild(createElement("span", { className: "text-xs text-slate-500 shrink-0 w-24", text: label }));
      const valueWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1 overflow-visible" });
      if (valueContent instanceof DocumentFragment) {
        while (valueContent.firstChild) valueWrap.appendChild(valueContent.firstChild);
      } else {
        valueWrap.appendChild(valueContent);
      }
      cell.appendChild(valueWrap);
      shortFieldsGrid.appendChild(cell);
    }

    function addRow(label: string, valueContent: HTMLElement | DocumentFragment) {
      const row = createElement("div", { className: "flex flex-col sm:flex-row sm:items-start gap-0.5 sm:gap-3 py-3 px-4 border-b border-slate-100 last:border-b-0" });
      const labelEl = createElement("span", { className: "text-xs text-slate-500 shrink-0 sm:w-28 pt-0.5", text: label });
      const valueWrap = createElement("div", { className: "flex-1 min-w-0 flex flex-wrap items-center gap-1.5" });
      if (valueContent instanceof DocumentFragment) {
        while (valueContent.firstChild) valueWrap.appendChild(valueContent.firstChild);
      } else {
        valueWrap.appendChild(valueContent);
      }
      row.appendChild(labelEl);
      row.appendChild(valueWrap);
      detailsCard.appendChild(row);
    }

    const sowDateInput = document.createElement("input");
    sowDateInput.type = "date";
    sowDateInput.className =
      "input input-sm flex-1 min-w-0 w-full text-xs text-slate-800 min-h-7 py-1 px-2 rounded-lg border border-slate-200 bg-white";
    sowDateInput.value = sowEndRaw ?? "";
    sowDateInput.addEventListener("change", async () => {
      const val = sowDateInput.value ? sowDateInput.value : null;
      const p = projects.find((x) => x.id === project.id);
      if (p) p.sowEndDate = val;
      if (supabase) await supabase.from("projects").update({ sow_end_date: val }).eq("id", project.id);
      render();
    });
    sowDateInput.disabled = !isEditMode;
    const sowValueWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1" });
    sowValueWrap.appendChild(sowDateInput);
    if (sowEndRaw) {
      const clearSowBtn = createElement("button", {
        type: "button",
        className: "btn btn-ghost btn-xs rounded-md text-slate-500 hover:text-slate-700 hover:bg-slate-100 p-0 min-h-0 h-auto font-normal text-xs transition-colors",
        text: "Clear",
      }) as HTMLButtonElement;
      clearSowBtn.disabled = !isEditMode;
      clearSowBtn.addEventListener("click", async () => {
        sowDateInput.value = "";
        const p = projects.find((x) => x.id === project.id);
        if (p) p.sowEndDate = null;
        if (supabase) await supabase.from("projects").update({ sow_end_date: null }).eq("id", project.id);
        render();
      });
      sowValueWrap.appendChild(clearSowBtn);
    }

    const daysValueEl = createElement("span", {
      className: "text-xs font-medium " + (isActive ? "text-emerald-700" : "text-slate-800"),
      text: daysLabel,
    });

    const METHODOLOGY_OPTIONS: { value: MethodologyType; label: string }[] = [
      { value: "Scrum", label: "Scrum" },
      { value: "Kanban", label: "Kanban" },
      { value: "N/A", label: "N/A" },
    ];
    const STATUS_COLOR_OPTIONS: { value: StatusColor; label: string }[] = [
      { value: "Green", label: "Green" },
      { value: "Amber", label: "Amber" },
      { value: "Red", label: "Red" },
    ];

    function makeDropdown<T extends string>(
      currentValue: T | null,
      options: { value: T; label: string }[],
      emptyLabel: string,
      onSelect: (value: T | null) => void,
      editable = true,
    ) {
      const wrap = createElement("div", { className: "dropdown dropdown-end w-full min-w-0" });
      const trigger = createElement("button", {
        type: "button",
        className:
          "btn btn-sm btn-ghost justify-start gap-1 min-h-7 h-7 px-2 text-xs text-slate-700 border border-slate-200 rounded-md bg-white hover:bg-slate-50 hover:border-slate-300 w-full min-w-0 transition-colors text-left",
      }) as HTMLButtonElement;
      trigger.disabled = !editable;
      const triggerText = createElement("span", { className: "truncate", text: currentValue ? options.find((o) => o.value === currentValue)?.label ?? currentValue : emptyLabel });
      trigger.appendChild(triggerText);
      wrap.appendChild(trigger);
      const menu = createElement("ul", {
        className:
          "menu dropdown-content menu-sm z-[300] mt-1 min-w-full rounded-md bg-white border border-slate-200 shadow-lg p-1 max-h-48 overflow-y-auto",
      });
      const emptyLi = createElement("li", {});
      const emptyBtn = createElement("button", { type: "button", className: "text-xs text-slate-600 py-1.5", text: emptyLabel }) as HTMLButtonElement;
      emptyBtn.addEventListener("click", () => {
        onSelect(null);
        wrap.classList.remove("dropdown-open");
        render();
      });
      emptyLi.appendChild(emptyBtn);
      menu.appendChild(emptyLi);
      options.forEach(({ value, label }) => {
        const li = createElement("li", {});
        const btn = createElement("button", { type: "button", className: "text-xs text-slate-700 py-1.5", text: label }) as HTMLButtonElement;
        btn.addEventListener("click", () => {
          onSelect(value);
          wrap.classList.remove("dropdown-open");
          render();
        });
        li.appendChild(btn);
        menu.appendChild(li);
      });
      wrap.appendChild(menu);
      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        wrap.classList.toggle("dropdown-open");
        const close = () => {
          wrap.classList.remove("dropdown-open");
          document.removeEventListener("click", close);
        };
        setTimeout(() => document.addEventListener("click", close), 0);
      });
      return wrap;
    }

    const methodologyDropdown = makeDropdown<MethodologyType>(
      project.methodology,
      METHODOLOGY_OPTIONS,
      "",
      (v) => {
        const p = projects.find((x) => x.id === project.id);
        if (p) p.methodology = v;
        if (supabase) supabase.from("projects").update({ methodology: v }).eq("id", project.id);
      },
      isEditMode,
    );

    function makeStatusDropdown(
      current: StatusColor | null,
      column: "scope_timeline" | "risks" | "capacity_vs_plan",
      key: "scopeTimeline" | "risks" | "capacityVsPlan",
    ) {
      return makeDropdown<StatusColor>(
        current,
        STATUS_COLOR_OPTIONS,
        "",
        (v) => {
          const p = projects.find((x) => x.id === project.id);
          if (p) (p as Record<string, StatusColor | null>)[key] = v;
          if (supabase) supabase.from("projects").update({ [column]: v }).eq("id", project.id);
        },
        isEditMode,
      );
    }

    const stackStorage = (project.techStack ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && TECH_STACK_OPTIONS.includes(s));
    const selectedStack = new Set<string>(stackStorage);
    function getStackDisplay(): string {
      if (selectedStack.size === 0) return "";
      return Array.from(selectedStack).join(", ");
    }
    function persistStack() {
      const p = projects.find((x) => x.id === project.id);
      const val = selectedStack.size === 0 ? null : Array.from(selectedStack).join(", ");
      if (p && p.techStack !== val) {
        p.techStack = val;
        if (supabase) void supabase.from("projects").update({ tech_stack: val }).eq("id", project.id);
      }
    }
    const stackWrap = createElement("div", { className: "dropdown dropdown-end w-full min-w-0" });
    const stackTrigger = createElement("button", {
      type: "button",
      className:
        "btn btn-sm btn-ghost justify-start min-h-7 h-7 px-2 text-xs font-normal text-slate-700 border border-slate-200 rounded-md bg-white hover:bg-slate-50 hover:border-slate-300 w-full min-w-0 text-left",
    }) as HTMLButtonElement;
    const stackTriggerText = createElement("span", { className: "truncate block", text: getStackDisplay() || "Select…" });
    stackTrigger.appendChild(stackTriggerText);
    stackWrap.appendChild(stackTrigger);
    const stackMenu = createElement("div", {
      className: "dropdown-content z-[300] mt-1 min-w-[16rem] max-h-64 overflow-y-auto rounded-md bg-white border border-slate-200 shadow-lg p-2",
    });
    stackMenu.style.pointerEvents = "none";
    TECH_STACK_OPTIONS.forEach((label) => {
      const labelWrap = createElement("label", { className: "flex items-center gap-2 cursor-pointer py-1.5 px-2 rounded hover:bg-slate-50 text-xs text-slate-700" });
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "checkbox checkbox-sm rounded border-slate-300";
      checkbox.checked = selectedStack.has(label);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selectedStack.add(label);
        else selectedStack.delete(label);
        stackTriggerText.textContent = getStackDisplay() || "Select…";
        persistStack();
      });
      labelWrap.appendChild(checkbox);
      labelWrap.appendChild(document.createTextNode(label));
      stackMenu.appendChild(labelWrap);
    });
    stackWrap.appendChild(stackMenu);
    stackTrigger.disabled = !isEditMode;
    stackTrigger.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!isEditMode) return;
      const isOpening = !stackWrap.classList.contains("dropdown-open");
      stackWrap.classList.toggle("dropdown-open");
      stackMenu.style.pointerEvents = isOpening ? "auto" : "none";
      const close = () => {
        stackWrap.classList.remove("dropdown-open");
        stackMenu.style.pointerEvents = "none";
        document.removeEventListener("click", close);
      };
      setTimeout(() => document.addEventListener("click", close), 0);
    });

    function normalizeUrl(s: string): string {
      const t = s.trim();
      if (!t) return t;
      if (/^https?:\/\//i.test(t)) return t;
      if (!/\s/.test(t) && t.includes(".")) return "https://" + t;
      return t;
    }
    function isUrlLike(s: string | null): boolean {
      if (!s || !s.trim()) return false;
      const t = s.trim();
      return /^https?:\/\//i.test(t) || (!/\s/.test(t) && t.includes("."));
    }
    function urlHref(s: string): string {
      const t = s.trim();
      if (/^https?:\/\//i.test(t)) return t;
      return "https://" + t;
    }
    function makeTextCell(
      label: string,
      value: string | null,
      dbColumn: "sow_link" | "hubspot_deal" | "netsuite_project_code",
      projectKey: "sowLink" | "hubspotDeal" | "netsuiteProjectCode",
    ) {
      const input = document.createElement("input");
      input.type = "text";
      input.className =
        "input input-sm flex-1 min-w-0 w-full text-xs text-slate-800 min-h-7 py-1 px-2 rounded-lg border border-slate-200 bg-white";
      input.placeholder = "";
      input.value = value ?? "";
      input.disabled = !isEditMode;
      input.addEventListener("blur", async () => {
        const val = input.value.trim() || null;
        const p = projects.find((x) => x.id === project.id);
        if (p && (p[projectKey] !== val)) {
          p[projectKey] = val;
          if (supabase) await supabase.from("projects").update({ [dbColumn]: val }).eq("id", project.id);
          render();
        }
      });
      return input;
    }
    function makeUrlCell(
      value: string | null,
      dbColumn: "sow_link" | "hubspot_deal",
      projectKey: "sowLink" | "hubspotDeal",
    ): HTMLElement {
      if (!isEditMode && value && isUrlLike(value)) {
        const a = document.createElement("a");
        a.href = urlHref(value);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.className = "text-xs text-indigo-600 hover:text-indigo-800 hover:underline truncate min-w-0 max-w-full";
        a.textContent = value.trim();
        return a;
      }
      const input = document.createElement("input");
      input.type = "url";
      input.className =
        "input input-sm flex-1 min-w-0 w-full text-xs text-slate-800 min-h-7 py-1 px-2 rounded-lg border border-slate-200 bg-white";
      input.placeholder = "https://";
      input.value = value ?? "";
      input.addEventListener("blur", async () => {
        let val = input.value.trim() || null;
        if (val) val = normalizeUrl(val);
        const p = projects.find((x) => x.id === project.id);
        if (p && (p[projectKey] !== val)) {
          p[projectKey] = val;
          if (supabase) await supabase.from("projects").update({ [dbColumn]: val }).eq("id", project.id);
          render();
        }
      });
      return input;
    }
    function makeSowAmountCell() {
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.step = "0.01";
      input.className =
        "input input-sm flex-1 min-w-0 w-full text-xs text-slate-800 min-h-7 py-1 px-2 rounded-lg border border-slate-200 bg-white";
      input.placeholder = "";
      input.value = project.currentSowAmount != null ? String(project.currentSowAmount) : "";
      input.disabled = !isEditMode;
      input.addEventListener("blur", async () => {
        const raw = input.value.trim();
        const num = raw === "" ? null : Number(raw);
        const val = num != null && !Number.isNaN(num) && num >= 0 ? num : null;
        const p = projects.find((x) => x.id === project.id);
        if (p && p.currentSowAmount !== val) {
          p.currentSowAmount = val;
          if (supabase) await supabase.from("projects").update({ current_sow_amount: val }).eq("id", project.id);
          render();
        }
      });
      return input;
    }
    const sowLinkWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1" });
    sowLinkWrap.appendChild(makeUrlCell(project.sowLink, "sow_link", "sowLink"));
    const hubspotWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1" });
    hubspotWrap.appendChild(makeUrlCell(project.hubspotDeal, "hubspot_deal", "hubspotDeal"));
    const netsuiteWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1" });
    netsuiteWrap.appendChild(makeTextCell("Netsuite Project Code", project.netsuiteProjectCode, "netsuite_project_code", "netsuiteProjectCode"));
    const sowAmountWrap = createElement("div", { className: "flex flex-wrap items-center gap-1.5 min-w-0 flex-1" });
    const sowAmountDisplay = project.currentSowAmount != null ? formatCurrency(project.currentSowAmount) : "—";
    sowAmountWrap.appendChild(isEditMode ? makeSowAmountCell() : createElement("span", { className: "text-xs text-slate-800", text: sowAmountDisplay }));

    // Row 1: SOW Link, SOW Amount, SOW End Date, Days Remaining
    addGridCell("SOW Link", sowLinkWrap);
    addGridCell("SOW Amount", sowAmountWrap);
    addGridCell("SOW End Date", sowValueWrap);
    addGridCell("Days Remaining", daysValueEl);
    // Row 2: Hubspot Deal, Netsuite Project Code
    addGridCell("Hubspot Deal", hubspotWrap);
    addGridCell("Netsuite Project Code", netsuiteWrap);
    // Row 3: Scope & Timeline, Risks, Capacity Vs. Plan, Methodology, Stack Tecnológico
    addGridCell("Scope & Timeline", makeStatusDropdown(project.scopeTimeline, "scope_timeline", "scopeTimeline"));
    addGridCell("Risks", makeStatusDropdown(project.risks, "risks", "risks"));
    addGridCell("Capacity Vs. Plan", makeStatusDropdown(project.capacityVsPlan, "capacity_vs_plan", "capacityVsPlan"));
    addGridCell("Methodology", methodologyDropdown);
    addGridCell("Stack Tecnológico", stackWrap, 2);
    detailsCard.appendChild(shortFieldsGrid);

    function makeEditableDetailsRow(
      label: string,
      field: "overall_status_description" | "delivery_highlights" | "path_to_green" | "risks_summary",
      projectKey: "overallStatusDescription" | "deliveryHighlights" | "pathToGreen" | "risksSummary",
      value: string | null,
    ) {
      const textarea = document.createElement("textarea");
      textarea.className =
        "textarea w-full min-h-[64px] rounded-lg p-2 text-xs resize-y " +
        "bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 " +
        "focus:border-slate-300 focus:outline-none focus:ring-1 focus:ring-slate-200";
      textarea.rows = 2;
      textarea.placeholder = "";
      textarea.value = value ?? "";
      textarea.disabled = !isEditMode;
      textarea.addEventListener("blur", async () => {
        const newVal = textarea.value.trim() || null;
        const p = projects.find((x) => x.id === project.id);
        if (p && (p as Record<string, string | null>)[projectKey] !== newVal) {
          (p as Record<string, string | null>)[projectKey] = newVal;
          if (supabase) await supabase.from("projects").update({ [field]: newVal }).eq("id", project.id);
        }
      });
      addRow(label, textarea);
    }

    makeEditableDetailsRow("Overall Status Description", "overall_status_description", "overallStatusDescription", project.overallStatusDescription);
    makeEditableDetailsRow("Delivery Highlights", "delivery_highlights", "deliveryHighlights", project.deliveryHighlights);
    makeEditableDetailsRow("Risks Summary", "risks_summary", "risksSummary", project.risksSummary);
    makeEditableDetailsRow("Path To Green", "path_to_green", "pathToGreen", project.pathToGreen);

    const detailsCardFooter = createElement("div", {
      className: "flex justify-end items-center gap-2 px-4 pb-4",
    });
    const editDetailsBtn = createElement("button", { className: BTN_OUTLINE_SM + " text-xs", text: "Edit" }) as HTMLButtonElement;
    editDetailsBtn.type = "button";
    editDetailsBtn.addEventListener("click", () => {
      projectDetailsEditMode = true;
      render();
    });
    const cancelEditBtn = createElement("button", { className: BTN_GHOST_SM + " text-xs", text: "Cancel" }) as HTMLButtonElement;
    cancelEditBtn.type = "button";
    cancelEditBtn.addEventListener("click", () => {
      projectDetailsEditMode = false;
      render();
    });
    const saveDetailsBtn = createElement("button", { className: BTN_PRIMARY_SM + " text-xs", text: "Save" }) as HTMLButtonElement;
    saveDetailsBtn.type = "button";
    saveDetailsBtn.addEventListener("click", async () => {
      const p = projects.find((x) => x.id === project.id);
      if (!p) {
        alert("Project not found.");
        return;
      }
      const confirmed = await openConfirmModal({
        title: "Save changes?",
        message: "Are you sure you want to save the changes?",
        confirmLabel: "Save",
        danger: false,
      });
      if (!confirmed) return;
      saveDetailsBtn.disabled = true;
      saveDetailsBtn.textContent = "Saving…";
      try {
        if (supabase) {
          const { error } = await supabase
            .from("projects")
            .update({
              tech_stack: p.techStack,
              methodology: p.methodology,
              scope_timeline: p.scopeTimeline,
              risks: p.risks,
              capacity_vs_plan: p.capacityVsPlan,
              overall_status_description: p.overallStatusDescription,
              delivery_highlights: p.deliveryHighlights,
              path_to_green: p.pathToGreen,
              risks_summary: p.risksSummary,
              sow_end_date: p.sowEndDate,
              sow_link: p.sowLink,
              hubspot_deal: p.hubspotDeal,
              netsuite_project_code: p.netsuiteProjectCode,
              current_sow_amount: p.currentSowAmount,
            })
            .eq("id", project.id);
          if (error) {
            alert(`Could not save: ${error.message}`);
            return;
          }
        } else {
          alert("No database connected. Changes are not persisted.");
        }
        projectDetailsEditMode = false;
        saveDetailsBtn.textContent = "Saved";
        setTimeout(() => {
          render();
        }, 600);
      } catch (err) {
        alert(`Could not save: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        saveDetailsBtn.disabled = false;
        if (saveDetailsBtn.textContent === "Saving…") saveDetailsBtn.textContent = "Save";
      }
    });
    if (isEditMode) {
      detailsCardFooter.appendChild(cancelEditBtn);
      detailsCardFooter.appendChild(saveDetailsBtn);
    } else {
      detailsCardFooter.appendChild(editDetailsBtn);
    }
    (detailsCard.lastElementChild as HTMLElement)?.classList.add("border-b-0");
    detailsCard.appendChild(detailsCardFooter);

    detailsBlock.appendChild(detailsCard);

    const stakeholdersSection = createElement("div", { className: "flex flex-col gap-4 mt-8" });
    const stakeholdersHeader = createElement("div", {
      className: "flex items-center justify-between gap-4 w-full",
    });
    const stakeholdersTitle = createElement("h3", {
      className: "m-0 mb-0.5 text-sm font-semibold text-slate-600",
      text: "Stakeholders",
    });
    const addStakeholderBtn = createElement("button", { className: BTN_PRIMARY_SM, text: "Add" }) as HTMLButtonElement;
    addStakeholderBtn.type = "button";
    stakeholdersHeader.appendChild(stakeholdersTitle);
    stakeholdersHeader.appendChild(addStakeholderBtn);
    stakeholdersSection.appendChild(stakeholdersHeader);

    function getRoleLabel(roleKey: string): string {
      const r = STAKEHOLDER_ROLES.find((x) => x.key === roleKey);
      return r?.label ?? (roleKey || "—");
    }

    function openStakeholderModal(editing: ProjectStakeholder | null) {
      const overlay = createModalOverlay();
      const modal = createModalBox();
      modal.classList.add("overflow-visible");
      modal.addEventListener("click", (e) => e.stopPropagation());
      const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3" });
      const modalTitle = createElement("h3", {
        className: "m-0 text-[0.85rem] font-semibold text-slate-800",
        text: editing ? "Edit Stakeholder" : "Add Stakeholder",
      });
      const closeBtn = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
      closeBtn.type = "button";
      modalHeader.appendChild(modalTitle);
      modalHeader.appendChild(closeBtn);
      modal.appendChild(modalHeader);
      const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;
      const rowClass = "flex items-center gap-3 w-full";
      const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-16";
      const nameGroup = createElement("div", { className: rowClass });
      const nameLabel = createElement("label", { className: labelClass, text: "Name" }) as HTMLLabelElement;
      nameLabel.htmlFor = "modal-stake-name";
      const nameInput = createElement("input") as HTMLInputElement;
      nameInput.id = "modal-stake-name";
      nameInput.name = "name";
      nameInput.autocomplete = "off";
      nameInput.className = "input input-bordered input-sm flex-1 min-w-0 text-xs border-slate-200 bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
      nameInput.type = "text";
      nameInput.value = editing?.name ?? "";
      nameGroup.appendChild(nameLabel);
      nameGroup.appendChild(nameInput);
      let selectedRoleKey: string | null = editing?.roleKey ?? null;
      const roleGroup = createElement("div", { className: rowClass });
      const roleLabel = createElement("span", { className: labelClass, text: "Role" });
      const roleWrap = createElement("div", { className: "dropdown dropdown-end flex-1 min-w-0" });
      const roleTrigger = createElement("button", { className: "btn btn-sm btn-ghost min-h-8 h-8 px-2.5 text-xs font-normal text-slate-700 border border-slate-200 rounded-md bg-slate-50 hover:bg-slate-100 hover:border-slate-300 w-full transition-colors justify-start text-left" }) as HTMLButtonElement;
      roleTrigger.type = "button";
      const roleTriggerSpan = createElement("span", { className: "truncate block text-left font-normal", text: selectedRoleKey ? (STAKEHOLDER_ROLES.find((r) => r.key === selectedRoleKey)?.label ?? selectedRoleKey) : "" });
      roleTrigger.appendChild(roleTriggerSpan);
      roleWrap.appendChild(roleTrigger);
      const roleMenu = createElement("ul", { className: "menu dropdown-content menu-sm z-[100] mt-1 min-w-full rounded-md bg-white border border-slate-200 shadow-lg p-1 max-h-48 overflow-y-auto text-xs flex flex-col gap-0" }) as HTMLUListElement;
      roleMenu.style.pointerEvents = "none";
      const roleEmptyLi = createElement("li", { className: "block w-full" });
      const roleEmptyBtn = createElement("button", { type: "button", className: "text-xs text-slate-600 py-1.5 w-full text-left block", text: "" }) as HTMLButtonElement;
      roleEmptyBtn.addEventListener("click", (e) => {
        e.preventDefault();
        selectedRoleKey = null;
        roleTriggerSpan.textContent = "";
        roleWrap.classList.remove("dropdown-open");
        roleMenu.style.pointerEvents = "none";
      });
      roleEmptyLi.appendChild(roleEmptyBtn);
      roleMenu.appendChild(roleEmptyLi);
      STAKEHOLDER_ROLES.forEach(({ key, label }) => {
        const li = createElement("li", { className: "block w-full" });
        const btn = createElement("button", { type: "button", className: "text-xs text-slate-700 py-1.5 w-full text-left block", text: label }) as HTMLButtonElement;
        btn.type = "button";
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          selectedRoleKey = key;
          roleTriggerSpan.textContent = label;
          roleWrap.classList.remove("dropdown-open");
          roleMenu.style.pointerEvents = "none";
        });
        li.appendChild(btn);
        roleMenu.appendChild(li);
      });
      roleWrap.appendChild(roleMenu);
      roleTrigger.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isOpening = !roleWrap.classList.contains("dropdown-open");
        roleWrap.classList.toggle("dropdown-open");
        roleMenu.style.pointerEvents = isOpening ? "auto" : "none";
        const close = () => {
          roleWrap.classList.remove("dropdown-open");
          roleMenu.style.pointerEvents = "none";
          document.removeEventListener("click", close);
        };
        setTimeout(() => document.addEventListener("click", close), 0);
      });
      roleGroup.appendChild(roleLabel);
      roleGroup.appendChild(roleWrap);
      const emailGroup = createElement("div", { className: rowClass });
      const emailLabel = createElement("label", { className: labelClass, text: "Email" }) as HTMLLabelElement;
      emailLabel.htmlFor = "modal-stake-email";
      const emailInput = createElement("input") as HTMLInputElement;
      emailInput.id = "modal-stake-email";
      emailInput.name = "email";
      emailInput.autocomplete = "off";
      emailInput.placeholder = "";
      emailInput.className = "input input-bordered input-sm flex-1 min-w-0 text-xs border-slate-200 bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
      emailInput.type = "email";
      emailInput.inputMode = "email";
      emailInput.value = editing?.email ?? "";
      emailInput.addEventListener("blur", () => {
        const v = emailInput.value.trim();
        if (v) emailInput.value = v.toLowerCase();
      });
      emailGroup.appendChild(emailLabel);
      emailGroup.appendChild(emailInput);
      const portfolio = portfolios.find((p) => p.id === project.portfolioId);
      const clientName = portfolio?.client?.trim() || "Client";
      const TEAM_OPTIONS = [
        { value: "", label: "" },
        { value: "Halo", label: "Halo" },
        { value: clientName, label: clientName },
      ];
      let selectedTeamValue = editing?.team?.trim() ?? "";
      const validTeam = TEAM_OPTIONS.some((o) => o.value && o.value === selectedTeamValue) ? selectedTeamValue : "";
      if (!validTeam) selectedTeamValue = "";
      const teamGroup = createElement("div", { className: rowClass + " relative z-10" });
      const teamLabel = createElement("span", { className: labelClass, text: "Team" });
      const teamWrap = createElement("div", { className: "dropdown dropdown-end flex-1 min-w-0" });
      const teamTrigger = createElement("button", { className: "btn btn-sm btn-ghost min-h-8 h-8 px-2.5 text-xs font-normal text-slate-700 border border-slate-200 rounded-md bg-slate-50 hover:bg-slate-100 hover:border-slate-300 w-full transition-colors justify-start text-left" }) as HTMLButtonElement;
      teamTrigger.type = "button";
      const teamTriggerSpan = createElement("span", { className: "truncate block text-left font-normal", text: selectedTeamValue || "" });
      teamTrigger.appendChild(teamTriggerSpan);
      teamWrap.appendChild(teamTrigger);
      const teamMenu = createElement("ul", { className: "menu dropdown-content menu-sm z-[100] mt-1 min-w-full rounded-md bg-white border border-slate-200 shadow-lg p-1 text-xs flex flex-col gap-0" }) as HTMLUListElement;
      teamMenu.style.pointerEvents = "none";
      TEAM_OPTIONS.forEach(({ value, label }) => {
        const li = createElement("li", { className: "block w-full" });
        const btn = createElement("button", { type: "button", className: "text-xs text-slate-700 py-1.5 w-full text-left block font-normal", text: value || "" }) as HTMLButtonElement;
        btn.type = "button";
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          selectedTeamValue = value;
          teamTriggerSpan.textContent = value || "";
          teamWrap.classList.remove("dropdown-open");
          teamMenu.style.pointerEvents = "none";
        });
        li.appendChild(btn);
        teamMenu.appendChild(li);
      });
      teamWrap.appendChild(teamMenu);
      teamTrigger.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isOpening = !teamWrap.classList.contains("dropdown-open");
        teamWrap.classList.toggle("dropdown-open");
        teamMenu.style.pointerEvents = isOpening ? "auto" : "none";
        const close = () => {
          teamWrap.classList.remove("dropdown-open");
          teamMenu.style.pointerEvents = "none";
          document.removeEventListener("click", close);
        };
        setTimeout(() => document.addEventListener("click", close), 0);
      });
      teamGroup.appendChild(teamLabel);
      teamGroup.appendChild(teamWrap);
      const formActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
      const submitBtn = createElement("button", { className: BTN_PRIMARY_SM, text: editing ? "Save" : "Add" }) as HTMLButtonElement;
      submitBtn.type = "submit";
      const cancelBtn = createElement("button", { className: BTN_OUTLINE_SM, text: "Cancel" }) as HTMLButtonElement;
      cancelBtn.type = "button";
      formActions.appendChild(cancelBtn);
      formActions.appendChild(submitBtn);
      form.appendChild(nameGroup);
      form.appendChild(roleGroup);
      form.appendChild(emailGroup);
      form.appendChild(teamGroup);
      form.appendChild(formActions);
      modal.appendChild(form);
      overlay.appendChild(modal);

      function closeModal() {
        overlay.remove();
      }
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      closeBtn.addEventListener("click", closeModal);
      cancelBtn.addEventListener("click", closeModal);

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = nameInput.value.trim();
        const roleKey = selectedRoleKey ?? "";
        const email = emailInput.value.trim();
        const team = selectedTeamValue.trim();
        if (supabase) {
          if (editing) {
            const { data, error } = await supabase
              .from("project_stakeholders")
              .update({
                name: name || null,
                role_key: roleKey || null,
                email: email || null,
                team: team || null,
              })
              .eq("id", editing.id)
              .select("id")
              .single();
            if (!error) {
              const idx = projectStakeholders.findIndex((s) => s.id === editing.id);
              if (idx >= 0) {
                projectStakeholders[idx] = {
                  ...projectStakeholders[idx],
                  name,
                  roleKey,
                  email,
                  team,
                };
              }
            }
          } else {
            const { data, error } = await supabase
              .from("project_stakeholders")
              .insert({
                project_id: project.id,
                name: name || null,
                role_key: roleKey || null,
                email: email || null,
                team: team || null,
              })
              .select("id")
              .single();
            if (error) {
              alert(`Could not add stakeholder: ${error.message}`);
              return;
            }
            const insertedId = data?.id != null ? Number((data as { id: number }).id) : null;
            if (insertedId != null) {
              projectStakeholders.push({
                id: insertedId,
                projectId: project.id,
                name,
                roleKey,
                email,
                team,
              });
            }
          }
        } else {
          if (editing) {
            const idx = projectStakeholders.findIndex((s) => s.id === editing.id);
            if (idx >= 0) {
              projectStakeholders[idx] = {
                ...projectStakeholders[idx],
                name,
                roleKey,
                email,
                team,
              };
            }
          } else {
            const newId = Math.max(0, ...projectStakeholders.map((s) => s.id)) + 1;
            projectStakeholders.push({
              id: newId,
              projectId: project.id,
              name,
              roleKey,
              email,
              team,
            });
          }
        }
        closeModal();
        render();
      });

      document.body.appendChild(overlay);
      nameInput.focus();
    }

    const list = projectStakeholders.filter((s) => s.projectId === project.id);
    const stSortKey = stakeholdersSortKey;
    const stSortDir = stakeholdersSortDir;
    const sortedList = [...list].sort((a, b) => {
      let cmp = 0;
      if (stSortKey === "name") cmp = (a.name ?? "").localeCompare(b.name ?? "");
      else if (stSortKey === "role") cmp = getRoleLabel(a.roleKey).localeCompare(getRoleLabel(b.roleKey));
      else if (stSortKey === "email") cmp = (a.email ?? "").localeCompare(b.email ?? "");
      else cmp = (a.team ?? "").localeCompare(b.team ?? "");
      return stSortDir === "asc" ? cmp : -cmp;
    });
    const totalStakeholders = sortedList.length;
    const totalStakeholderPages = Math.max(1, Math.ceil(totalStakeholders / STAKEHOLDERS_PAGE_SIZE));
    const stakeholderPage = Math.min(Math.max(0, stakeholdersPage), totalStakeholderPages - 1);
    const pageList = sortedList.slice(
      stakeholderPage * STAKEHOLDERS_PAGE_SIZE,
      (stakeholderPage + 1) * STAKEHOLDERS_PAGE_SIZE,
    );
    const stakeCellClass = "text-xs text-slate-500 py-1.5";
    const tableWrap = createElement("div", {
      className: "overflow-x-auto rounded-box border border-slate-200 bg-white",
    });
    const table = document.createElement("table");
    table.className = "table table-xs table-zebra";
    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    const stakeHeaderCols: { key: typeof stSortKey; label: string }[] = [
      { key: "name", label: "Name" },
      { key: "role", label: "Role" },
      { key: "email", label: "Email" },
      { key: "team", label: "Team" },
    ];
    stakeHeaderCols.forEach(({ key, label }) => {
      const th = document.createElement("th");
      th.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
      const wrap = document.createElement("span");
      wrap.className = "inline-flex items-center gap-1.5";
      wrap.textContent = label;
      const iconWrap = document.createElement("span");
      iconWrap.className = "inline-flex flex-col justify-center";
      iconWrap.appendChild(makeTableSortIcon(stSortKey === key, stSortDir));
      wrap.appendChild(iconWrap);
      th.appendChild(wrap);
      th.addEventListener("click", () => {
        stakeholdersSortKey = key;
        stakeholdersSortDir = stSortKey === key && stSortDir === "asc" ? "desc" : "asc";
        stakeholdersPage = 0;
        render();
      });
      headerRow.appendChild(th);
    });
    const actionsTh = document.createElement("th");
    actionsTh.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
    actionsTh.textContent = "Actions";
    headerRow.appendChild(actionsTh);
    thead.appendChild(headerRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    if (list.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.className = stakeCellClass + " text-slate-500";
      td.textContent = "No stakeholders yet. Use \"Add Stakeholder\" to add one.";
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      for (const s of pageList) {
        const tr = document.createElement("tr");
        tr.className = "border-slate-100";
        const nameTd = document.createElement("td");
        nameTd.className = stakeCellClass + " font-medium text-slate-700";
        nameTd.textContent = s.name || "—";
        tr.appendChild(nameTd);
        tr.appendChild(createElement("td", { className: stakeCellClass + " text-slate-600", text: getRoleLabel(s.roleKey) }));
        tr.appendChild(createElement("td", { className: stakeCellClass + " text-slate-600", text: s.email || "—" }));
        tr.appendChild(createElement("td", { className: stakeCellClass + " text-slate-600", text: s.team || "—" }));
        const tdActions = document.createElement("td");
        tdActions.className = "py-1.5 text-center whitespace-nowrap";
        const actionsWrap = document.createElement("div");
        actionsWrap.className = "flex items-center justify-center gap-2";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
        editBtn.setAttribute("aria-label", "Edit");
        const eyeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        eyeSvg.setAttribute("class", "w-4 h-4");
        eyeSvg.setAttribute("viewBox", "0 0 24 24");
        eyeSvg.setAttribute("fill", "none");
        eyeSvg.setAttribute("stroke", "currentColor");
        eyeSvg.setAttribute("stroke-width", "2");
        eyeSvg.setAttribute("stroke-linecap", "round");
        eyeSvg.setAttribute("stroke-linejoin", "round");
        eyeSvg.innerHTML = "<path d=\"M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>";
        editBtn.appendChild(eyeSvg);
        editBtn.addEventListener("click", () => openStakeholderModal(s));
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-error hover:text-error hover:bg-red-50 border-0";
        deleteBtn.setAttribute("aria-label", "Delete");
        const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        trashSvg.setAttribute("class", "w-4 h-4");
        trashSvg.setAttribute("viewBox", "0 0 24 24");
        trashSvg.setAttribute("fill", "none");
        trashSvg.setAttribute("stroke", "currentColor");
        trashSvg.setAttribute("stroke-width", "2");
        trashSvg.setAttribute("stroke-linecap", "round");
        trashSvg.setAttribute("stroke-linejoin", "round");
        trashSvg.innerHTML = "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
        deleteBtn.appendChild(trashSvg);
        deleteBtn.addEventListener("click", async () => {
          const confirmed = await openConfirmModal({
            title: "Delete stakeholder?",
            message: "Remove this stakeholder from the project?",
            confirmLabel: "Delete",
            danger: true,
          });
          if (!confirmed) return;
          if (supabase) {
            await supabase.from("project_stakeholders").delete().eq("id", s.id);
          }
          projectStakeholders = projectStakeholders.filter((x) => x.id !== s.id);
          render();
        });
        actionsWrap.appendChild(editBtn);
        actionsWrap.appendChild(deleteBtn);
        tdActions.appendChild(actionsWrap);
        tr.appendChild(tdActions);
        tbody.appendChild(tr);
      }
    }
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    stakeholdersSection.appendChild(tableWrap);

    {
      const paginationBar = createElement("div", {
        className: "flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500",
      });
      const start = totalStakeholders === 0 ? 0 : stakeholderPage * STAKEHOLDERS_PAGE_SIZE + 1;
      const end = totalStakeholders === 0 ? 0 : Math.min((stakeholderPage + 1) * STAKEHOLDERS_PAGE_SIZE, totalStakeholders);
      paginationBar.appendChild(
        createElement("span", {
          text: totalStakeholders === 0 ? "Showing 0 of 0" : `Showing ${start}-${end} of ${totalStakeholders}`,
        }),
      );
      const navWrap = createElement("div", { className: "flex items-center gap-1" });
      const prevBtn = createElement("button", {
        type: "button",
        className:
          "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
        text: "‹",
      }) as HTMLButtonElement;
      prevBtn.disabled = stakeholderPage <= 0;
      prevBtn.addEventListener("click", () => {
        if (stakeholderPage > 0) {
          stakeholdersPage = stakeholderPage - 1;
          render();
        }
      });
      const nextBtn = createElement("button", {
        type: "button",
        className:
          "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
        text: "›",
      }) as HTMLButtonElement;
      nextBtn.disabled = stakeholderPage >= totalStakeholderPages - 1;
      nextBtn.addEventListener("click", () => {
        if (stakeholderPage < totalStakeholderPages - 1) {
          stakeholdersPage = stakeholderPage + 1;
          render();
        }
      });
      navWrap.appendChild(prevBtn);
      navWrap.appendChild(nextBtn);
      paginationBar.appendChild(navWrap);
      stakeholdersSection.appendChild(paginationBar);
    }

    detailsBlock.appendChild(stakeholdersSection);

    addStakeholderBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openStakeholderModal(null);
    }, true);

    wrap.appendChild(detailsBlock);
    return wrap;
  }

  if (activeProjectDetailsTab === "links") {
    const linksBlock = createElement("div", {
      className: "mt-1 flex flex-col gap-1",
    });
    const headerRow = createElement("div", { className: "flex items-center justify-between gap-3" });
    const title = createElement("h3", {
      className: "m-0 mb-0.5 text-sm font-semibold text-slate-600",
      text: "Project links",
    });
    const addBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: "Add",
    }) as HTMLButtonElement;
    addBtn.type = "button";
    headerRow.appendChild(title);
    headerRow.appendChild(addBtn);
    linksBlock.appendChild(headerRow);

    const linksForProject = projectLinks.filter((l) => l.projectId === project.id);
    const sortedLinks = [...linksForProject].sort((a, b) => {
      let cmp = 0;
      if (linksSortKey === "name") cmp = (a.name ?? "").localeCompare(b.name ?? "");
      else cmp = (a.url ?? "").localeCompare(b.url ?? "");
      return linksSortDir === "asc" ? cmp : -cmp;
    });
    const totalLinks = sortedLinks.length;
    const maxLinksPage = Math.max(1, Math.ceil(totalLinks / LINKS_PAGE_SIZE));
    if (linksPage >= maxLinksPage) linksPage = Math.max(0, maxLinksPage - 1);
    const pageLinks = sortedLinks.slice(
      linksPage * LINKS_PAGE_SIZE,
      (linksPage + 1) * LINKS_PAGE_SIZE,
    );

    function openProjectLinkModal(editing?: ProjectLink) {
      const overlay = createModalOverlay();
      const modal = createModalBox("border-0");
      modal.addEventListener("click", (e) => e.stopPropagation());

      const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
      const modalTitle = createElement("h3", {
        className: "m-0 text-[0.85rem] font-semibold text-slate-800",
        text: editing ? "Edit project link" : "Add project link",
      });
      const closeBtn = createElement("button", {
        className: BTN_MODAL_CLOSE,
        text: "×",
      }) as HTMLButtonElement;
      closeBtn.type = "button";

      modalHeader.appendChild(modalTitle);
      modalHeader.appendChild(closeBtn);
      modal.appendChild(modalHeader);

      const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
      modal.appendChild(separator);

      const rowClass = "flex items-center gap-3 w-full";
      const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-24";
      const inputClass = "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

      const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;

      const nameRow = createElement("div", { className: rowClass });
      const nameLabel = createElement("label", { className: labelClass, text: "Name" }) as HTMLLabelElement;
      nameLabel.htmlFor = "modal-projlink-name";
      const nameInput = createElement("input") as HTMLInputElement;
      nameInput.id = "modal-projlink-name";
      nameInput.name = "name";
      nameInput.autocomplete = "off";
      nameInput.className = inputClass;
      nameInput.type = "text";
      nameInput.value = editing?.name ?? "";
      nameRow.appendChild(nameLabel);
      nameRow.appendChild(nameInput);

      const urlRow = createElement("div", { className: rowClass });
      const urlLabel = createElement("label", { className: labelClass, text: "URL" }) as HTMLLabelElement;
      urlLabel.htmlFor = "modal-projlink-url";
      const urlInput = createElement("input") as HTMLInputElement;
      urlInput.id = "modal-projlink-url";
      urlInput.name = "url";
      urlInput.autocomplete = "off";
      urlInput.className = inputClass;
      urlInput.type = "text";
      urlInput.placeholder = "";
      urlInput.value = editing?.url ?? "";
      urlRow.appendChild(urlLabel);
      urlRow.appendChild(urlInput);

      const formActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
      const submitBtn = createElement("button", {
        className: BTN_PRIMARY_SM,
        text: editing ? "Save" : "Add",
      }) as HTMLButtonElement;
      submitBtn.type = "submit";
      const cancelBtn = createElement("button", {
        className: BTN_OUTLINE_SM,
        text: "Cancel",
      }) as HTMLButtonElement;
      cancelBtn.type = "button";
      formActions.appendChild(cancelBtn);
      formActions.appendChild(submitBtn);

      form.appendChild(nameRow);
      form.appendChild(urlRow);
      form.appendChild(formActions);
      modal.appendChild(form);
      overlay.appendChild(modal);

      function closeModal() {
        overlay.remove();
      }
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      closeBtn.addEventListener("click", closeModal);
      cancelBtn.addEventListener("click", closeModal);

      let linkSaved = false;
      async function doSave() {
        if (linkSaved) return;
        const name = nameInput.value.trim() || urlInput.value.trim() || "Untitled";
        const url = urlInput.value.trim();
        if (!url) {
          alert("Please enter a URL.");
          return;
        }
        linkSaved = true;
        if (editing) {
          if (supabase) {
            const { error } = await supabase
              .from("project_links")
              .update({ name: name || null, url })
              .eq("id", editing.id);
            if (error) {
              alert(`Could not update link: ${error.message}`);
              linkSaved = false;
              return;
            }
          }
          const idx = projectLinks.findIndex((l) => l.id === editing.id);
          if (idx >= 0) {
            projectLinks[idx] = { ...projectLinks[idx], name, url };
          }
        } else {
          if (supabase) {
            const { data, error } = await supabase
              .from("project_links")
              .insert({ project_id: project.id, name: name || null, url })
              .select("id")
              .single();
            if (error) {
              alert(`Could not add link: ${error.message}`);
              linkSaved = false;
              return;
            }
            const insertedId = data?.id != null ? Number((data as { id: number }).id) : null;
            if (insertedId != null) {
              projectLinks.push({ id: insertedId, projectId: project.id, name, url });
            }
          } else {
            const newId = Math.max(0, ...projectLinks.map((l) => l.id)) + 1;
            projectLinks.push({ id: newId, projectId: project.id, name, url });
          }
        }
        linksPage = 0;
        closeModal();
        render();
      }

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        void doSave();
      });
      submitBtn.addEventListener("click", (e) => {
        e.preventDefault();
        void doSave();
      });

      document.body.appendChild(overlay);
      nameInput.focus();
    }

    addBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openProjectLinkModal();
    }, true);

    const tableWrapper = createElement("div", {
      className: "mt-1.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
    });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";
    const thead = document.createElement("thead");
    const headerRowLinks = document.createElement("tr");
    const linkHeaderCols: { key: "name" | "url"; label: string }[] = [
      { key: "name", label: "Name" },
      { key: "url", label: "URL" },
    ];
    linkHeaderCols.forEach(({ key, label }) => {
      const th = document.createElement("th");
      th.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
      const wrap = document.createElement("span");
      wrap.className = "inline-flex items-center gap-1.5";
      wrap.textContent = label;
      const iconWrap = document.createElement("span");
      iconWrap.className = "inline-flex flex-col justify-center";
      iconWrap.appendChild(makeTableSortIcon(linksSortKey === key, linksSortDir));
      wrap.appendChild(iconWrap);
      th.appendChild(wrap);
      th.addEventListener("click", () => {
        linksSortKey = key;
        linksSortDir = linksSortKey === key && linksSortDir === "asc" ? "desc" : "asc";
        linksPage = 0;
        render();
      });
      headerRowLinks.appendChild(th);
    });
    const actionsTh = document.createElement("th");
    actionsTh.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
    actionsTh.textContent = "Actions";
    headerRowLinks.appendChild(actionsTh);
    thead.appendChild(headerRowLinks);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const linkCellClass = "text-xs text-slate-500 py-1.5";
    if (totalLinks === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 3;
      td.className = linkCellClass + " text-slate-500";
      td.textContent = "No links yet. Use \"Add\" to create one.";
      tr.appendChild(td);
      tbody.appendChild(tr);
    } else {
      pageLinks.forEach((link) => {
        const tr = document.createElement("tr");
        tr.className = "border-slate-100";
        const nameTd = document.createElement("td");
        nameTd.className = linkCellClass + " text-slate-600";
        nameTd.textContent = link.name || "—";
        tr.appendChild(nameTd);
        const urlCell = document.createElement("td");
        urlCell.className = linkCellClass + " text-slate-600";
        const urlBtn = createElement("button", {
          className: "btn btn-ghost btn-xs p-0 min-h-0 h-auto text-xs font-normal text-slate-600 hover:text-slate-800 hover:bg-slate-100 border-0",
          text: link.url,
        }) as HTMLButtonElement;
        urlBtn.type = "button";
        urlBtn.addEventListener("click", () => window.open(link.url, "_blank"));
        urlCell.appendChild(urlBtn);
        tr.appendChild(urlCell);
        const actionsTd = document.createElement("td");
        actionsTd.className = "py-1.5 text-center whitespace-nowrap";
        const actionsWrap = document.createElement("div");
        actionsWrap.className = "flex items-center justify-center gap-2";
        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
        editBtn.setAttribute("aria-label", "Edit");
        const eyeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        eyeSvg.setAttribute("class", "w-4 h-4");
        eyeSvg.setAttribute("viewBox", "0 0 24 24");
        eyeSvg.setAttribute("fill", "none");
        eyeSvg.setAttribute("stroke", "currentColor");
        eyeSvg.setAttribute("stroke-width", "2");
        eyeSvg.setAttribute("stroke-linecap", "round");
        eyeSvg.setAttribute("stroke-linejoin", "round");
        eyeSvg.innerHTML = "<path d=\"M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>";
        editBtn.appendChild(eyeSvg);
        editBtn.addEventListener("click", () => openProjectLinkModal(link));
        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
        deleteBtn.setAttribute("aria-label", "Delete");
        const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        trashSvg.setAttribute("class", "w-4 h-4");
        trashSvg.setAttribute("viewBox", "0 0 24 24");
        trashSvg.setAttribute("fill", "none");
        trashSvg.setAttribute("stroke", "currentColor");
        trashSvg.setAttribute("stroke-width", "2");
        trashSvg.setAttribute("stroke-linecap", "round");
        trashSvg.setAttribute("stroke-linejoin", "round");
        trashSvg.innerHTML = "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
        deleteBtn.appendChild(trashSvg);
        deleteBtn.addEventListener("click", async () => {
          const confirmed = await openConfirmModal({
            title: "Delete link?",
            message: "Are you sure you want to remove this link?",
            confirmLabel: "Delete",
            danger: true,
          });
          if (!confirmed) return;
          if (supabase) {
            const { error } = await supabase.from("project_links").delete().eq("id", link.id);
            if (error) {
              alert(`Could not delete link: ${error.message}`);
              return;
            }
          }
          projectLinks = projectLinks.filter((l) => l.id !== link.id);
          render();
        });
        actionsWrap.appendChild(editBtn);
        actionsWrap.appendChild(deleteBtn);
        actionsTd.appendChild(actionsWrap);
        tr.appendChild(actionsTd);
        tbody.appendChild(tr);
      });
    }

    table.appendChild(tbody);
    tableWrapper.appendChild(table);
    linksBlock.appendChild(tableWrapper);

    const linksPagerRow = createElement("div", {
      className: "flex items-center justify-between gap-2 mt-2 flex-wrap",
    });
    const linksPagerInfo = createElement("span", { className: "text-xs text-slate-500" });
    const linksStart = totalLinks === 0 ? 0 : linksPage * LINKS_PAGE_SIZE + 1;
    const linksEnd = totalLinks === 0 ? 0 : Math.min((linksPage + 1) * LINKS_PAGE_SIZE, totalLinks);
    linksPagerInfo.textContent =
      totalLinks === 0
        ? "Showing 0 of 0"
        : `Showing ${linksStart}–${linksEnd} of ${totalLinks}`;
    linksPagerRow.appendChild(linksPagerInfo);
    const linksPagerBtns = createElement("div", { className: "flex items-center gap-1" });
    const linksPrevBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
      text: "‹",
    }) as HTMLButtonElement;
    const linksNextBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
      text: "›",
    }) as HTMLButtonElement;
    linksPrevBtn.disabled = linksPage <= 0;
    linksNextBtn.disabled = linksPage >= maxLinksPage - 1 || maxLinksPage <= 1;
    linksPrevBtn.addEventListener("click", () => {
      if (linksPage <= 0) return;
      linksPage -= 1;
      render();
    });
    linksNextBtn.addEventListener("click", () => {
      if (linksPage >= maxLinksPage - 1) return;
      linksPage += 1;
      render();
    });
    linksPagerBtns.appendChild(linksPrevBtn);
    linksPagerBtns.appendChild(linksNextBtn);
    linksPagerRow.appendChild(linksPagerBtns);
    linksBlock.appendChild(linksPagerRow);

    wrap.appendChild(linksBlock);
    return wrap;
  }

  if (activeProjectDetailsTab === "files") {
    const filesBlock = createElement("div", {
      className: "mt-1 flex flex-col gap-1 pb-6",
    });
    const filesTitle = createElement("h3", {
      className: "m-0 mb-0.5 text-sm font-semibold text-slate-600",
      text: "Project files",
    });
    filesBlock.appendChild(filesTitle);

    const dropZone = createElement("div", {
      className:
        "flex flex-col items-center justify-center min-h-[140px] py-6 px-6 mb-4 border border-dashed border-slate-200 rounded-md bg-slate-50 cursor-pointer transition-colors hover:border-slate-300 hover:bg-slate-100/80 files-drop-zone",
    });
    const dropZoneIcon = document.createElement("div");
    dropZoneIcon.className = "text-slate-400 mb-2";
    dropZoneIcon.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>';
    const dropZoneText = document.createElement("p");
    dropZoneText.className = "m-0 mb-0.5 text-xs font-medium text-slate-600";
    dropZoneText.textContent = "Click to upload or drag and drop";
    const dropZoneHint = createElement("p", {
      className: "m-0 text-[0.6875rem] text-slate-500",
      text: "Max 50 MB · PDF, Word, Excel, images",
    });
    const fileInput = document.createElement("input");
    fileInput.id = "files-drop-zone-input";
    fileInput.name = "file";
    fileInput.type = "file";
    fileInput.className = "hidden files-drop-zone-input";
    fileInput.accept = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.gif";
    fileInput.multiple = false;

    let droppedFile: File | null = null;

    function openUploadModal(initialFile?: File) {
      droppedFile = initialFile ?? null;
      const overlay = createModalOverlay();
      const modal = createModalBox("border-0");
      modal.addEventListener("click", (e) => e.stopPropagation());
      const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
      const modalTitle = createElement("h3", { className: "m-0 text-[0.85rem] font-semibold text-slate-800", text: "Upload file" });
      const closeBtn = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
      closeBtn.type = "button";
      modalHeader.appendChild(modalTitle);
      modalHeader.appendChild(closeBtn);
      modal.appendChild(modalHeader);
      const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
      modal.appendChild(separator);
      const rowClass = "flex items-center gap-3 w-full";
      const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-28";
      const inputClass = "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
      const textareaClass = "textarea textarea-bordered textarea-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-16 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
      const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;
      const titleGroup = createElement("div", { className: rowClass });
      const titleLabel = createElement("label", { className: labelClass, text: "Title" }) as HTMLLabelElement;
      titleLabel.htmlFor = "modal-upload-title";
      const titleInput = createElement("input") as HTMLInputElement;
      titleInput.id = "modal-upload-title";
      titleInput.name = "title";
      titleInput.autocomplete = "off";
      titleInput.className = inputClass;
      titleInput.type = "text";
      titleInput.required = true;
      titleInput.placeholder = "";
      titleGroup.appendChild(titleLabel);
      titleGroup.appendChild(titleInput);
      const descGroup = createElement("div", { className: rowClass + " items-start" });
      const descLabel = createElement("label", { className: labelClass, text: "Description" }) as HTMLLabelElement;
      descLabel.htmlFor = "modal-upload-desc";
      const descInput = document.createElement("textarea");
      descInput.id = "modal-upload-desc";
      descInput.name = "description";
      descInput.className = textareaClass;
      descInput.rows = 3;
      descInput.placeholder = "";
      descGroup.appendChild(descLabel);
      descGroup.appendChild(descInput);
      const fileGroup = createElement("div", { className: rowClass });
      const fileLabel = createElement("label", { className: labelClass, text: "File" }) as HTMLLabelElement;
      fileLabel.htmlFor = "modal-upload-file";
      const modalFileInput = document.createElement("input");
      modalFileInput.id = "modal-upload-file";
      modalFileInput.name = "file";
      modalFileInput.type = "file";
      modalFileInput.accept = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.gif";
      modalFileInput.className = "file-input file-input-bordered file-input-sm flex-1 min-w-0 text-xs";
      if (droppedFile) {
        const fileNote = createElement("p", { className: "text-xs text-slate-600 flex-1 min-w-0", text: droppedFile.name });
        fileGroup.appendChild(fileLabel);
        fileGroup.appendChild(fileNote);
      } else {
        modalFileInput.required = true;
        fileGroup.appendChild(fileLabel);
        fileGroup.appendChild(modalFileInput);
      }
      const formActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
      const submitBtn = createElement("button", { className: BTN_PRIMARY_SM, text: "Upload" }) as HTMLButtonElement;
      submitBtn.type = "submit";
      const cancelBtn = createElement("button", {
        className: BTN_GHOST_SM,
        text: "Cancel",
      }) as HTMLButtonElement;
      cancelBtn.type = "button";
      formActions.appendChild(submitBtn);
      formActions.appendChild(cancelBtn);
      form.appendChild(titleGroup);
      form.appendChild(descGroup);
      form.appendChild(fileGroup);
      form.appendChild(formActions);
      modal.appendChild(form);
      overlay.appendChild(modal);

      function closeModal() {
        droppedFile = null;
        overlay.remove();
      }
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      closeBtn.addEventListener("click", closeModal);
      cancelBtn.addEventListener("click", closeModal);

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = titleInput.value.trim();
        const file = droppedFile ?? modalFileInput.files?.[0];
        if (!title || !file || !supabase) return;
        if (file.size > 50 * 1024 * 1024) {
          alert("File size must be 50 MB or less.");
          return;
        }
        const desc = (descInput as HTMLTextAreaElement).value.trim();
        const path = `project_${project.id}/${crypto.randomUUID()}_${file.name}`;
        const { error } = await supabase.storage
          .from("sow")
          .upload(path, file, { upsert: false, metadata: { title, description: desc || "" } });
        if (error) {
          alert(`Upload failed: ${error.message}`);
          return;
        }
        closeModal();
        await refreshFilesList();
      });

      document.body.appendChild(overlay);
      titleInput.focus();
    }

    dropZone.appendChild(dropZoneIcon);
    dropZone.appendChild(dropZoneText);
    dropZone.appendChild(dropZoneHint);
    dropZone.appendChild(fileInput);

    dropZone.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest(".files-drop-zone-input")) return;
      if (!supabase) {
        alert("Storage is not configured.");
        return;
      }
      fileInput.value = "";
      fileInput.click();
    });
    fileInput.addEventListener("change", (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) openUploadModal(file);
    });
    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add("border-slate-300", "bg-slate-100");
    });
    dropZone.addEventListener("dragleave", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove("border-slate-300", "bg-slate-100");
    });
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove("border-slate-300", "bg-slate-100");
      const file = e.dataTransfer?.files?.[0];
      if (!file || !supabase) return;
      if (file.size > 50 * 1024 * 1024) {
        alert("File size must be 50 MB or less.");
        return;
      }
      openUploadModal(file);
    });

    filesBlock.appendChild(dropZone);

    const attachedSection = createElement("div", { className: "mt-4" });
    const attachedTitle = createElement("h3", {
      className: "m-0 mb-0.5 text-sm font-semibold text-slate-600",
      text: "Attached files",
    });
    attachedSection.appendChild(attachedTitle);
    const filesTableWrapper = createElement("div", {
      className: "mt-1.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
    });
    const filesTable = document.createElement("table");
    filesTable.className = "table table-xs";

    async function refreshFilesList() {
      if (!filesTable.isConnected) return;
      filesTable.querySelector("tbody")?.remove();

      const loadingBody = document.createElement("tbody");
      const loadingTr = document.createElement("tr");
      const loadingTd = document.createElement("td");
      loadingTd.colSpan = 4;
      loadingTd.className = "text-xs text-slate-500 py-1.5";
      loadingTd.textContent = "Loading files...";
      loadingTr.appendChild(loadingTd);
      loadingBody.appendChild(loadingTr);
      filesTable.appendChild(loadingBody);

      const tbody = document.createElement("tbody");
      if (!supabase) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 4;
        td.className = "text-xs text-slate-500 py-1.5";
        td.textContent = "Storage is not configured.";
        tr.appendChild(td);
        tbody.appendChild(tr);
        filesTable.querySelector("tbody")?.remove();
        filesTable.appendChild(tbody);
        return;
      }
      const prefix = `project_${project.id}/`;
      const { data: listData, error } = await supabase.storage.from("sow").list(`project_${project.id}`);
      if (!filesTable.isConnected) return;
      if (error) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 4;
        td.className = "text-xs text-slate-500 py-1.5";
        td.textContent = error.message.includes("Bucket not found") ? "Files storage is not set up yet." : `Error: ${error.message}`;
        tr.appendChild(td);
        tbody.appendChild(tr);
        filesTable.querySelector("tbody")?.remove();
        filesTable.appendChild(tbody);
        return;
      }
      const fileItems = (listData ?? []).filter((f) => f.name && !(f as { name?: string }).name?.startsWith("."));
      if (fileItems.length === 0) {
        const tr = document.createElement("tr");
        const td = document.createElement("td");
        td.colSpan = 4;
        td.className = "text-xs text-slate-500 py-1.5";
        td.textContent = "No files uploaded yet.";
        tr.appendChild(td);
        tbody.appendChild(tr);
      } else {
        function formatDate(iso: string | undefined): string {
          if (!iso) return "—";
          try {
            const d = new Date(iso);
            return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
          } catch {
            return "—";
          }
        }
        for (const file of fileItems) {
          const name = (file as { name: string }).name;
          const path = `${prefix}${name}`;
          let title = name;
          let description = "";
          let created: string | undefined = (file as { created_at?: string }).created_at;
          const { data: fileInfo } = await supabase.storage.from("sow").info(path);
          if (!filesTable.isConnected) return;
          if (fileInfo?.metadata && typeof fileInfo.metadata === "object") {
            const meta = fileInfo.metadata as Record<string, unknown>;
            if (typeof meta.title === "string" && meta.title.trim()) title = meta.title.trim();
            if (typeof meta.description === "string") description = meta.description.trim();
          }
          if (fileInfo?.created_at) created = fileInfo.created_at;

          const tr = document.createElement("tr");
          tr.className = "border-slate-100";
          const cellClass = "text-xs text-slate-600 py-1.5";
          const titleTd = document.createElement("td");
          titleTd.className = cellClass;
          titleTd.textContent = title;
          tr.appendChild(titleTd);
          const descTd = document.createElement("td");
          descTd.className = cellClass + " text-slate-500 max-w-[280px]";
          descTd.textContent = description || "—";
          tr.appendChild(descTd);
          const dateTd = document.createElement("td");
          dateTd.className = cellClass + " text-slate-500";
          dateTd.textContent = formatDate(created);
          tr.appendChild(dateTd);
          const tdActions = document.createElement("td");
          tdActions.className = "py-1.5 text-center whitespace-nowrap";
          const actionsWrap = document.createElement("div");
          actionsWrap.className = "flex items-center justify-center gap-2";
          const downloadBtn = document.createElement("button");
          downloadBtn.type = "button";
          downloadBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
          downloadBtn.setAttribute("aria-label", "Download");
          const downloadSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          downloadSvg.setAttribute("class", "w-4 h-4");
          downloadSvg.setAttribute("viewBox", "0 0 24 24");
          downloadSvg.setAttribute("fill", "none");
          downloadSvg.setAttribute("stroke", "currentColor");
          downloadSvg.setAttribute("stroke-width", "2");
          downloadSvg.setAttribute("stroke-linecap", "round");
          downloadSvg.setAttribute("stroke-linejoin", "round");
          downloadSvg.innerHTML = "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\"/><line x1=\"12\" y1=\"15\" x2=\"12\" y2=\"3\"/>";
          downloadBtn.appendChild(downloadSvg);
          downloadBtn.addEventListener("click", async () => {
            const { data: signed } = await supabase!.storage.from("sow").createSignedUrl(path, 60);
            if (signed?.signedUrl) window.open(signed.signedUrl, "_blank");
            else alert("Could not generate download link.");
          });
          const deleteBtn = document.createElement("button");
          deleteBtn.type = "button";
          deleteBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
          deleteBtn.setAttribute("aria-label", "Delete");
          const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          trashSvg.setAttribute("class", "w-4 h-4");
          trashSvg.setAttribute("viewBox", "0 0 24 24");
          trashSvg.setAttribute("fill", "none");
          trashSvg.setAttribute("stroke", "currentColor");
          trashSvg.setAttribute("stroke-width", "2");
          trashSvg.setAttribute("stroke-linecap", "round");
          trashSvg.setAttribute("stroke-linejoin", "round");
          trashSvg.innerHTML = "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
          deleteBtn.appendChild(trashSvg);
          deleteBtn.addEventListener("click", async () => {
            const confirmed = await openConfirmModal({
              title: "Delete file?",
              message: "This file will be permanently removed. This cannot be undone.",
              confirmLabel: "Delete",
              danger: true,
            });
            if (!confirmed) return;
            const { error: err } = await supabase!.storage.from("sow").remove([path]);
            if (err) alert(`Delete failed: ${err.message}`);
            else await refreshFilesList();
          });
          actionsWrap.appendChild(downloadBtn);
          actionsWrap.appendChild(deleteBtn);
          tdActions.appendChild(actionsWrap);
          tr.appendChild(tdActions);
          tbody.appendChild(tr);
        }
      }
      if (!filesTable.isConnected) return;
      filesTable.querySelector("tbody")?.remove();
      filesTable.appendChild(tbody);
    }

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    ["Title", "Description", "Date uploaded", "Actions"].forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      th.className =
        "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs" +
        (text === "Actions" ? " text-center w-px whitespace-nowrap" : "");
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    filesTable.appendChild(thead);
    filesTableWrapper.appendChild(filesTable);
    attachedSection.appendChild(filesTableWrapper);
    filesBlock.appendChild(attachedSection);

    wrap.appendChild(filesBlock);
    // Defer so the table is in the DOM when we check isConnected and append tbody
    setTimeout(() => void refreshFilesList(), 0);
    return wrap;
  }

  if (activeProjectDetailsTab === "financials") {
    const financialsBlock = createElement("div", { className: "mt-2 flex flex-col gap-1 overflow-visible" });
    const members = projectTeamMembers.filter((m) => m.projectId === project.id);

    function openPtoReportModal(): void {
      const reportOverlay = createModalOverlay(1);
      const reportModal = createModalBox("border-0 flex flex-col min-h-0 max-h-[90vh]", "max-w-3xl");
      reportModal.addEventListener("click", (e) => e.stopPropagation());

      const reportHeader = createElement("div", {
        className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3 shrink-0",
      });

      const reportTitleWrap = createElement("div", { className: "min-w-0" });
      const reportIconBg = createElement("div", {
        className: "shrink-0 w-7 h-7 rounded-md bg-slate-100 flex items-center justify-center",
      });
      const reportIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      reportIcon.setAttribute("class", "w-4 h-4 shrink-0 text-slate-600");
      reportIcon.setAttribute("viewBox", "0 0 24 24");
      reportIcon.setAttribute("fill", "none");
      reportIcon.setAttribute("stroke", "currentColor");
      reportIcon.setAttribute("stroke-width", "1.5");
      reportIcon.setAttribute("stroke-linecap", "round");
      reportIcon.setAttribute("stroke-linejoin", "round");
      reportIcon.setAttribute("aria-hidden", "true");
      reportIcon.innerHTML =
        '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>';
      reportIconBg.appendChild(reportIcon);

      const reportTitle = createElement("h3", {
        className: "m-0 text-[0.85rem] font-semibold text-slate-800",
        text: "PTO Report",
      });
      reportTitleWrap.appendChild(reportTitle);

      const reportCloseX = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
      reportCloseX.type = "button";
      reportHeader.appendChild(reportTitleWrap);
      reportHeader.appendChild(reportCloseX);
      reportModal.appendChild(reportHeader);

      const filterInputClass =
        "input input-bordered input-sm min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

      const filtersRow = createElement("div", {
        className: "flex flex-wrap items-end gap-3 mb-3 shrink-0",
      });
      const nameFilterWrap = createElement("div", { className: "flex flex-col gap-1 min-w-[10rem] flex-1" });
      nameFilterWrap.appendChild(
        createElement("span", {
          className: "text-xs text-slate-500 font-normal",
          text: "Employee name",
        }),
      );
      const nameFilterInput = createElement("input") as HTMLInputElement;
      nameFilterInput.type = "search";
      nameFilterInput.placeholder = "Filter by name…";
      nameFilterInput.autocomplete = "off";
      nameFilterInput.className = filterInputClass + " w-full";
      nameFilterWrap.appendChild(nameFilterInput);

      const fromWrap = createElement("div", { className: "flex flex-col gap-1 w-[9.75rem] shrink-0" });
      fromWrap.appendChild(
        createElement("span", {
          className: "text-xs text-slate-500 font-normal",
          text: "From",
        }),
      );
      const dateFromInput = createElement("input") as HTMLInputElement;
      dateFromInput.type = "date";
      dateFromInput.className = filterInputClass + " w-full";
      fromWrap.appendChild(dateFromInput);

      const toWrap = createElement("div", { className: "flex flex-col gap-1 w-[9.75rem] shrink-0" });
      toWrap.appendChild(
        createElement("span", {
          className: "text-xs text-slate-500 font-normal",
          text: "To",
        }),
      );
      const dateToInput = createElement("input") as HTMLInputElement;
      dateToInput.type = "date";
      dateToInput.className = filterInputClass + " w-full";
      toWrap.appendChild(dateToInput);

      filtersRow.appendChild(nameFilterWrap);
      filtersRow.appendChild(fromWrap);
      filtersRow.appendChild(toWrap);
      reportModal.appendChild(filtersRow);

      const statsStrip = createElement("div", {
        className:
          "flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[0.65rem] leading-snug text-slate-400 border-b border-slate-100 pb-2 mb-2 shrink-0",
      });
      reportModal.appendChild(statsStrip);

      const tableScroll = createElement("div", {
        className: "overflow-auto rounded-lg border border-slate-200 min-h-[12rem] max-h-[min(24rem,50vh)] bg-white",
      });
      const ptoTable = document.createElement("table");
      ptoTable.className =
        "table table-xs w-full border-collapse [&_thead]:bg-slate-50 [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-[1] " +
        "[&_th]:py-2.5 [&_th]:px-3 [&_td]:py-2 [&_td]:px-3 [&_th]:text-xs [&_td]:text-xs [&_th]:font-semibold [&_th]:text-slate-600 [&_td]:text-slate-700 " +
        "[&_tbody_tr:hover_td]:bg-slate-50/80 [&_tbody_td]:border-b [&_tbody_td]:border-slate-100";
      const ptoThead = document.createElement("thead");
      const ptoThr = document.createElement("tr");
      const ptoHeadCols: { label: string; align: "left" | "right" }[] = [
        { label: "Date", align: "left" },
        { label: "Employee", align: "left" },
        { label: "Role", align: "left" },
        { label: "Revenue impact", align: "left" },
        { label: "Actions", align: "right" },
      ];
      ptoHeadCols.forEach(({ label, align }) => {
        const th = document.createElement("th");
        th.className =
          (align === "right" ? "text-right " : "text-left ") + "whitespace-nowrap" + (align === "right" ? " w-px" : "");
        th.textContent = label;
        ptoThr.appendChild(th);
      });
      ptoThead.appendChild(ptoThr);
      ptoTable.appendChild(ptoThead);
      const ptoTbody = document.createElement("tbody");
      ptoTable.appendChild(ptoTbody);
      tableScroll.appendChild(ptoTable);
      reportModal.appendChild(tableScroll);

      const reportFooter = createElement("div", {
        className: "flex justify-end pt-3 mt-3 border-t border-slate-100 shrink-0",
      });
      const reportCloseBtn = createElement("button", { className: BTN_OUTLINE_SM, text: "Close" }) as HTMLButtonElement;
      reportCloseBtn.type = "button";
      reportFooter.appendChild(reportCloseBtn);
      reportModal.appendChild(reportFooter);
      reportOverlay.appendChild(reportModal);

      function getFilteredPtoRows(): ProjectPtoLogEntry[] {
        const nameQ = nameFilterInput.value.trim().toLowerCase();
        const from = dateFromInput.value.trim();
        const to = dateToInput.value.trim();
        return projectPtoLogs
          .filter((r) => r.projectId === project.id)
          .filter((r) => {
            if (nameQ && !r.employeeName.toLowerCase().includes(nameQ)) return false;
            if (from && r.dateYmd < from) return false;
            if (to && r.dateYmd > to) return false;
            return true;
          })
          .sort((a, b) =>
            a.dateYmd < b.dateYmd ? 1 : a.dateYmd > b.dateYmd ? -1 : b.loggedAt.localeCompare(a.loggedAt),
          );
      }

      function updateStatsStrip(): void {
        const filtered = getFilteredPtoRows();
        const n = filtered.length;
        const people = new Set(filtered.map((r) => r.projectTeamMemberId)).size;
        const projectTotal = projectPtoLogs.filter((r) => r.projectId === project.id).length;
        const filtersActive =
          nameFilterInput.value.trim() !== "" ||
          Boolean(dateFromInput.value.trim()) ||
          Boolean(dateToInput.value.trim());

        statsStrip.replaceChildren();
        const main = createElement("span", {
          className: "inline-flex flex-wrap items-baseline gap-x-1",
        });
        main.appendChild(
          createElement("span", {
            className: "font-medium tabular-nums text-slate-500",
            text: String(n),
          }),
        );
        main.appendChild(
          createElement("span", { text: n === 1 ? " PTO day · " : " PTO days · " }),
        );
        main.appendChild(
          createElement("span", {
            className: "font-medium tabular-nums text-slate-500",
            text: String(people),
          }),
        );
        main.appendChild(
          createElement("span", { text: people === 1 ? " resource" : " resources" }),
        );
        statsStrip.appendChild(main);
        if (filtersActive && projectTotal > n) {
          statsStrip.appendChild(
            createElement("span", {
              className: "text-slate-400/55 font-normal",
              text: ` · ${projectTotal} on project`,
            }),
          );
        }
      }

      function paintPtoTable(): void {
        const rows = getFilteredPtoRows();
        updateStatsStrip();
        ptoTbody.replaceChildren();
        if (rows.length === 0) {
          const tr = document.createElement("tr");
          const td = document.createElement("td");
          td.colSpan = 5;
          td.className = "text-xs text-slate-500 text-center py-10";
          td.textContent =
            projectPtoLogs.some((r) => r.projectId === project.id)
              ? "No PTO entries match the filters."
              : "No PTO has been logged for this project yet.";
          tr.appendChild(td);
          ptoTbody.appendChild(tr);
          return;
        }
        rows.forEach((r) => {
          const rowId = r.id;
          const tr = document.createElement("tr");
          const tdDate = document.createElement("td");
          tdDate.className = "whitespace-nowrap tabular-nums text-slate-700";
          tdDate.textContent = r.dateYmd;
          const tdEmp = document.createElement("td");
          tdEmp.className = "font-medium text-slate-800";
          tdEmp.textContent = r.employeeName;
          const tdRole = document.createElement("td");
          tdRole.className = "text-slate-600 max-w-[14rem] truncate";
          tdRole.title = r.mercerRole || "";
          tdRole.textContent = r.mercerRole?.trim() ? r.mercerRole : "—";
          const tdRev = document.createElement("td");
          tdRev.className = "text-slate-700";
          tdRev.textContent = r.revenueImpact ? "Yes" : "No";
          const tdAct = document.createElement("td");
          tdAct.className = "text-right whitespace-nowrap w-px";
          const delBtn = createElement("button", {
            type: "button",
            className:
              "btn btn-ghost btn-xs rounded-md text-slate-500 hover:text-error hover:bg-red-50/80 font-normal",
            text: "Delete",
          }) as HTMLButtonElement;
          delBtn.addEventListener("click", async (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const confirmed = await openConfirmModal({
              title: "Delete PTO entry?",
              message: `Remove the PTO record for ${r.employeeName} on ${r.dateYmd}? This cannot be undone.`,
              confirmLabel: "Delete",
              danger: true,
              stacked: true,
            });
            if (!confirmed) return;
            if (supabase) {
              const { error: delErr } = await supabase.from("project_pto_logs").delete().eq("id", rowId);
              if (delErr) {
                void openInfoModal({
                  title: "Could not delete PTO",
                  message: delErr.message,
                  okLabel: "OK",
                  stacked: true,
                });
                return;
              }
            }
            const idx = projectPtoLogs.findIndex((x) => x.id === rowId);
            if (idx >= 0) projectPtoLogs.splice(idx, 1);
            paintPtoTable();
            render();
          });
          tdAct.appendChild(delBtn);
          tr.appendChild(tdDate);
          tr.appendChild(tdEmp);
          tr.appendChild(tdRole);
          tr.appendChild(tdRev);
          tr.appendChild(tdAct);
          ptoTbody.appendChild(tr);
        });
      }

      paintPtoTable();
      nameFilterInput.addEventListener("input", paintPtoTable);
      dateFromInput.addEventListener("change", paintPtoTable);
      dateToInput.addEventListener("change", paintPtoTable);

      function closeReportModal(): void {
        reportOverlay.remove();
      }
      reportOverlay.addEventListener("click", (e) => {
        if (e.target === reportOverlay) closeReportModal();
      });
      reportCloseX.addEventListener("click", closeReportModal);
      reportCloseBtn.addEventListener("click", closeReportModal);

      document.body.appendChild(reportOverlay);
    }

    function openLogPtoModal(): void {
      const overlay = createModalOverlay();
      const modal = createModalBox("border-0");
      modal.addEventListener("click", (e) => e.stopPropagation());

      const modalHeader = createElement("div", {
        className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3",
      });
      const modalTitle = createElement("h3", {
        className: "m-0 text-[0.85rem] font-semibold text-slate-800",
        text: "Log PTO",
      });
      const closeBtn = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
      closeBtn.type = "button";
      modalHeader.appendChild(modalTitle);
      modalHeader.appendChild(closeBtn);
      modal.appendChild(modalHeader);

      const rowClass = "flex items-center gap-3 w-full min-w-0";
      const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-32";
      const inputClass =
        "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
      const selectFieldClass =
        SELECT_BASE + " flex-1 min-w-0 min-h-8 text-xs bg-slate-50 border-slate-200 text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

      const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;

      if (members.length === 0) {
        form.appendChild(
          createElement("p", {
            className: "text-xs text-slate-500 m-0",
            text: "No team assignments on this project. Add resources in the Halo Resources tab.",
          }),
        );
      }

      const empGroup = createElement("div", { className: rowClass });
      const empLabel = createElement("label", { className: labelClass, text: "Employee Name" }) as HTMLLabelElement;
      empLabel.htmlFor = "modal-pto-employee";
      empLabel.title =
        "If this person has several assignment periods on the project, the app picks the correct row from each PTO date (rate/allocation for that period).";
      const employeeSelect = document.createElement("select");
      employeeSelect.id = "modal-pto-employee";
      employeeSelect.name = "employee";
      employeeSelect.className = selectFieldClass;
      employeeSelect.required = members.length > 0;
      const empPlaceholder = document.createElement("option");
      empPlaceholder.value = "";
      empPlaceholder.textContent = members.length ? "Select…" : "No team on project";
      employeeSelect.appendChild(empPlaceholder);
      const seenPickerKeys = new Set<string>();
      const pickerOptions: { key: string; label: string }[] = [];
      members.forEach((m) => {
        const key = encodePtoEmployeePickerValue(m.employeeName ?? "", m.mercerRole ?? "");
        if (seenPickerKeys.has(key)) return;
        seenPickerKeys.add(key);
        const nm = (m.employeeName ?? "").trim();
        const rl = (m.mercerRole ?? "").trim();
        pickerOptions.push({
          key,
          label: rl ? `${nm} · ${rl}` : nm || "—",
        });
      });
      pickerOptions.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
      pickerOptions.forEach(({ key, label }) => {
        const o = document.createElement("option");
        o.value = key;
        o.textContent = label;
        employeeSelect.appendChild(o);
      });
      employeeSelect.disabled = pickerOptions.length === 0;
      empGroup.appendChild(empLabel);
      empGroup.appendChild(employeeSelect);
      form.appendChild(empGroup);

      const dateFromGroup = createElement("div", { className: rowClass });
      const dateFromLabel = createElement("label", { className: labelClass, text: "From" }) as HTMLLabelElement;
      dateFromLabel.htmlFor = "modal-pto-date-from";
      const dateFromInput = createElement("input") as HTMLInputElement;
      dateFromInput.type = "date";
      dateFromInput.id = "modal-pto-date-from";
      dateFromInput.name = "dateFrom";
      dateFromInput.required = true;
      dateFromInput.className = inputClass;
      dateFromInput.value = getTodayYMDLocal();
      dateFromGroup.appendChild(dateFromLabel);
      dateFromGroup.appendChild(dateFromInput);
      form.appendChild(dateFromGroup);

      const dateToGroup = createElement("div", { className: rowClass });
      const dateToLabel = createElement("label", {
        className: labelClass + " inline-flex flex-wrap items-baseline gap-x-1 gap-y-0",
      }) as HTMLLabelElement;
      dateToLabel.htmlFor = "modal-pto-date-to";
      dateToLabel.appendChild(createElement("span", { text: "To" }));
      dateToLabel.appendChild(
        createElement("span", {
          className: "text-[0.58rem] font-normal text-slate-400/65 normal-case tracking-wide",
          text: "(inclusive)",
        }),
      );
      const dateToInput = createElement("input") as HTMLInputElement;
      dateToInput.type = "date";
      dateToInput.id = "modal-pto-date-to";
      dateToInput.name = "dateTo";
      dateToInput.required = true;
      dateToInput.className = inputClass;
      dateToInput.value = getTodayYMDLocal();
      dateToGroup.appendChild(dateToLabel);
      dateToGroup.appendChild(dateToInput);
      form.appendChild(dateToGroup);

      const dateRangeError = createElement("p", {
        className:
          "hidden text-xs text-error m-0 pl-[calc(8rem+0.75rem)] max-w-full " +
          "max-[480px]:pl-0 max-[480px]:pt-0",
        text: "The start date (From) must be on or before the end date (To).",
      });
      form.appendChild(dateRangeError);

      const revGroup = createElement("div", { className: rowClass });
      const revLabel = createElement("label", { className: labelClass, text: "Revenue impact" }) as HTMLLabelElement;
      revLabel.htmlFor = "modal-pto-revenue";
      const revenueSelect = document.createElement("select");
      revenueSelect.id = "modal-pto-revenue";
      revenueSelect.name = "revenueImpact";
      revenueSelect.className = selectFieldClass;
      revenueSelect.required = true;
      [["", "Select…"], ["yes", "Yes"], ["no", "No"]].forEach(([val, lab]) => {
        const o = document.createElement("option");
        o.value = val;
        o.textContent = lab;
        revenueSelect.appendChild(o);
      });
      revGroup.appendChild(revLabel);
      revGroup.appendChild(revenueSelect);
      form.appendChild(revGroup);

      const formActions = createElement("div", {
        className: "flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100",
      });
      const cancelBtn = createElement("button", { className: BTN_GHOST_SM, text: "Cancel" }) as HTMLButtonElement;
      cancelBtn.type = "button";
      const submitBtn = createElement("button", { className: BTN_PRIMARY_SM, text: "Save" }) as HTMLButtonElement;
      submitBtn.type = "submit";
      submitBtn.disabled = members.length === 0;
      formActions.appendChild(cancelBtn);
      formActions.appendChild(submitBtn);
      form.appendChild(formActions);

      function validateDateRange(): void {
        const fromYmd = dateFromInput.value.trim();
        const toYmd = dateToInput.value.trim();
        const invalid = Boolean(fromYmd && toYmd && fromYmd > toYmd);
        const errBorder =
          " !border-error focus:!border-error focus:!ring-2 focus:!ring-error/20 focus:outline-none";
        if (invalid) {
          dateRangeError.classList.remove("hidden");
          dateFromInput.className = inputClass + errBorder;
          dateToInput.className = inputClass + errBorder;
        } else {
          dateRangeError.classList.add("hidden");
          dateFromInput.className = inputClass;
          dateToInput.className = inputClass;
        }
        submitBtn.disabled = members.length === 0 || invalid || pickerOptions.length === 0;
      }
      dateFromInput.addEventListener("change", validateDateRange);
      dateFromInput.addEventListener("input", validateDateRange);
      dateToInput.addEventListener("change", validateDateRange);
      dateToInput.addEventListener("input", validateDateRange);
      employeeSelect.addEventListener("change", validateDateRange);
      validateDateRange();

      modal.appendChild(form);
      overlay.appendChild(modal);

      function closeModal(): void {
        overlay.remove();
      }
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal();
      });
      closeBtn.addEventListener("click", closeModal);
      cancelBtn.addEventListener("click", closeModal);

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (members.length === 0) return;
        const who = decodePtoEmployeePickerValue(employeeSelect.value);
        if (!who || !employeeSelect.value) {
          alert("Please select an employee.");
          return;
        }
        const fromYmd = dateFromInput.value.trim();
        const toYmd = dateToInput.value.trim();
        if (!fromYmd || !toYmd) {
          alert("Please select both start and end dates.");
          return;
        }
        if (fromYmd > toYmd) {
          validateDateRange();
          return;
        }
        const allDaysInRange = enumerateDaysYmdInclusive(fromYmd, toYmd);
        if (allDaysInRange.length === 0) {
          alert("Invalid date range.");
          return;
        }
        const days = filterWeekdaysYmd(allDaysInRange);
        if (days.length === 0) {
          void openInfoModal({
            title: "No weekdays in range",
            message:
              "PTO is only saved for weekdays (Monday through Friday). The selected range has no weekdays—adjust the dates and try again.",
            okLabel: "OK",
            stacked: true,
          });
          return;
        }
        const rev = revenueSelect.value;
        if (rev !== "yes" && rev !== "no") {
          alert("Please select whether there is revenue impact.");
          return;
        }
        const perDayResolved: { dateYmd: string; tm: ProjectTeamMember }[] = [];
        const unresolvedDays: string[] = [];
        for (const d of days) {
          const tm = resolveProjectTeamMemberForPtoDay(project.id, who.n, who.r, d, members);
          if (!tm) unresolvedDays.push(d);
          else perDayResolved.push({ dateYmd: d, tm });
        }
        if (unresolvedDays.length > 0) {
          const sample = unresolvedDays.slice(0, 5).join(", ");
          const more = unresolvedDays.length > 5 ? ` (+${unresolvedDays.length - 5} more)` : "";
          void openInfoModal({
            title: "No assignment for these dates",
            message: `For ${who.n}${who.r ? ` (${who.r})` : ""}, there is no team assignment on this project covering these weekdays: ${sample}${more}. Check Halo Resources date ranges or adjust the PTO dates.`,
            okLabel: "OK",
            stacked: true,
          });
          return;
        }
        const conflictDays = perDayResolved.filter(({ dateYmd, tm }) =>
          hasPtoForMemberOnDay(project.id, tm.id, dateYmd),
        );
        if (conflictDays.length > 0) {
          const sample = conflictDays
            .slice(0, 5)
            .map((x) => x.dateYmd)
            .join(", ");
          const more = conflictDays.length > 5 ? ` (+${conflictDays.length - 5} more)` : "";
          void openInfoModal({
            title: "PTO already logged",
            message: `This employee already has PTO logged on: ${sample}${more}. A resource can have at most one PTO per day on this project. Adjust the range or remove existing entries.`,
            okLabel: "OK",
            stacked: true,
          });
          return;
        }
        const loggedAt = new Date().toISOString();
        const revenueImpact = rev === "yes";
        void (async () => {
          if (supabase) {
            const insertPayload = perDayResolved.map(({ dateYmd, tm }) => ({
              project_id: project.id,
              project_team_member_id: tm.id,
              employee_name: tm.employeeName,
              mercer_role: tm.mercerRole ?? "",
              pto_date: dateYmd,
              revenue_impact: revenueImpact,
              logged_at: loggedAt,
            }));
            const { data: inserted, error: insErr } = await supabase
              .from("project_pto_logs")
              .insert(insertPayload)
              .select(
                "id, project_id, project_team_member_id, employee_name, mercer_role, pto_date, revenue_impact, logged_at",
              );
            if (insErr) {
              void openInfoModal({
                title: "Could not save PTO",
                message:
                  insErr.message ||
                  "The PTO entries could not be saved. Check for duplicate days or database permissions.",
                okLabel: "OK",
                stacked: true,
              });
              return;
            }
            if (inserted && Array.isArray(inserted)) {
              type InsRow = {
                id: number;
                project_id: number;
                project_team_member_id: number;
                employee_name: string | null;
                mercer_role: string | null;
                pto_date: string;
                revenue_impact: boolean | null;
                logged_at: string | null;
              };
              (inserted as InsRow[]).forEach((row) => {
                projectPtoLogs.push({
                  id: Number(row.id),
                  projectId: Number(row.project_id),
                  projectTeamMemberId: Number(row.project_team_member_id),
                  employeeName: row.employee_name ?? "",
                  mercerRole: row.mercer_role ?? "",
                  dateYmd: String(row.pto_date).slice(0, 10),
                  revenueImpact: Boolean(row.revenue_impact),
                  loggedAt: row.logged_at ?? loggedAt,
                });
              });
              nextProjectPtoLogId = projectPtoLogs.reduce((m, r) => Math.max(m, r.id), 0) + 1;
            }
          } else {
            for (const { dateYmd, tm } of perDayResolved) {
              projectPtoLogs.push({
                id: nextProjectPtoLogId++,
                projectId: project.id,
                projectTeamMemberId: tm.id,
                employeeName: tm.employeeName,
                mercerRole: tm.mercerRole ?? "",
                dateYmd,
                revenueImpact,
                loggedAt,
              });
            }
          }
          render();
          const addAnother = await openYesNoModal({
            title: "Log another PTO?",
            message: "Do you want to log another PTO entry for this project?",
            yesLabel: "Yes",
            noLabel: "No",
            stacked: true,
          });
          if (addAnother) {
            employeeSelect.value = "";
            const t = getTodayYMDLocal();
            dateFromInput.value = t;
            dateToInput.value = t;
            revenueSelect.value = "";
            validateDateRange();
            employeeSelect.focus();
          } else {
            closeModal();
          }
        })();
      });

      document.body.appendChild(overlay);
    }

    const monthLabels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    // Forecast range: driven by period filter (same as Portfolio Details: Last Year, This Year, Q1–Q4)
    const today = new Date();
    const currentYear = today.getFullYear();
    const q = activeProjectFinancialsPeriod;
    const dataYear = q === "last-year" ? currentYear - 1 : currentYear;
    const quarterMonths =
      q === "last-year" || q == null
        ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
        : q === 1
          ? [1, 2, 3]
          : q === 2
            ? [4, 5, 6]
            : q === 3
              ? [7, 8, 9]
              : [10, 11, 12];
    const forecastMonths: string[] = quarterMonths.map((m) => `${dataYear}-${String(m).padStart(2, "0")}`);

    function getWorkingHoursForMonthFin(monthStr: string): number {
      return getForecastWorkingHoursForMonth(monthStr);
    }

    /** True if the given month (YYYY-MM) falls within the member's assignment start/end dates. */
    function isMonthInAssignmentFin(member: ProjectTeamMember, monthStr: string): boolean {
      const start = member.assignmentStartDate?.slice(0, 7) ?? null;
      const end = member.assignmentEndDate?.slice(0, 7) ?? null;
      if (!start && !end) return true;
      if (start && monthStr < start) return false;
      if (end && monthStr > end) return false;
      return true;
    }

    /** Rev = hours per month × SOW × Rate − PTO (if revenue impacted). Cost = hours × Team × Cost − PTO cost. */
    function getCalculatedRevAndCostFin(member: ProjectTeamMember, monthStr: string): { rev: number; cost: number } {
      if (!isMonthInAssignmentFin(member, monthStr)) return { rev: 0, cost: 0 };
      const hoursInMonth = getWorkingHoursForMonthFin(monthStr);
      const sowPct = member.sowAllocationPct / 100;
      const teamPct = member.teamAllocationPct / 100;
      const rev = hoursInMonth * sowPct * member.rate;
      const cost = hoursInMonth * teamPct * member.cost;
      const pto = getProjectPtoForecastDeductions(member, monthStr);
      return {
        rev: Math.max(0, rev - pto.rev),
        cost: Math.max(0, cost - pto.cost),
      };
    }

    /** Aliases so forecast table/summary below use the same PTO-aware helpers (must exist before activeMembers). */
    const getCalculatedRevAndCost = getCalculatedRevAndCostFin;
    const getWorkingHoursForMonth = getWorkingHoursForMonthFin;

    // Filter out members that have zero allocation (no rev/cost) across the whole selected period; sort by role then name
    const activeMembers = members
      .filter((member) =>
        forecastMonths.some((monthStr) => {
          const { rev, cost } = getCalculatedRevAndCost(member, monthStr);
          return rev !== 0 || cost !== 0;
        }),
      )
      .sort((a, b) => {
        const roleA = (a.mercerRole ?? "").trim().toLowerCase();
        const roleB = (b.mercerRole ?? "").trim().toLowerCase();
        const byRole = roleA.localeCompare(roleB);
        if (byRole !== 0) return byRole;
        return (a.employeeName ?? "").localeCompare(b.employeeName ?? "");
      });

    const periodLabel =
      activeProjectFinancialsPeriod === "last-year"
        ? "Last Year"
        : activeProjectFinancialsPeriod == null
          ? "This Year"
          : `Q${activeProjectFinancialsPeriod}`;
    const controls = createElement("div", {
      className: "flex items-center justify-between gap-2 mb-3 w-full flex-wrap",
    });
    const ptoActionsLeft = createElement("div", {
      className: "flex items-center gap-2 shrink-0",
    });
    const logPtoBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm gap-2 normal-case rounded-md bg-indigo-50 text-indigo-700 border-0 hover:bg-indigo-100 min-h-9 h-9 px-3 transition-colors shrink-0",
    }) as HTMLButtonElement;
    const logPtoIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    logPtoIcon.setAttribute("class", "w-4 h-4 shrink-0 text-indigo-600");
    logPtoIcon.setAttribute("viewBox", "0 0 24 24");
    logPtoIcon.setAttribute("fill", "none");
    logPtoIcon.setAttribute("stroke", "currentColor");
    logPtoIcon.setAttribute("stroke-width", "1.5");
    logPtoIcon.setAttribute("stroke-linecap", "round");
    logPtoIcon.setAttribute("stroke-linejoin", "round");
    logPtoIcon.setAttribute("aria-hidden", "true");
    logPtoIcon.innerHTML =
      '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>';
    logPtoBtn.appendChild(logPtoIcon);
    logPtoBtn.appendChild(createElement("span", { className: "text-xs font-normal", text: "Log PTO" }));
    logPtoBtn.addEventListener("click", () => openLogPtoModal());
    const ptoReportToolbarBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm gap-2 normal-case rounded-md bg-slate-100 text-slate-600 border-0 hover:bg-slate-200 min-h-9 h-9 px-3 transition-colors shrink-0",
      text: "PTO Report",
    }) as HTMLButtonElement;

    const ptoReportIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ptoReportIcon.setAttribute("class", "w-4 h-4 shrink-0 text-slate-600");
    ptoReportIcon.setAttribute("viewBox", "0 0 24 24");
    ptoReportIcon.setAttribute("fill", "none");
    ptoReportIcon.setAttribute("stroke", "currentColor");
    ptoReportIcon.setAttribute("stroke-width", "1.5");
    ptoReportIcon.setAttribute("stroke-linecap", "round");
    ptoReportIcon.setAttribute("stroke-linejoin", "round");
    ptoReportIcon.setAttribute("aria-hidden", "true");
    ptoReportIcon.innerHTML =
      '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="14" y2="17"/>';

    ptoReportToolbarBtn.textContent = "";
    ptoReportToolbarBtn.appendChild(ptoReportIcon);
    ptoReportToolbarBtn.appendChild(createElement("span", { className: "text-xs font-normal", text: "PTO Report" }));

    const projectPtoDaysCount = projectPtoLogs.filter((r) => r.projectId === project.id).length;
    ptoReportToolbarBtn.title =
      projectPtoDaysCount === 0
        ? "Open PTO report"
        : `Open PTO report — ${projectPtoDaysCount} PTO day${projectPtoDaysCount === 1 ? "" : "s"} on this project`;
    ptoReportToolbarBtn.addEventListener("click", () => openPtoReportModal());
    const periodDropdown = createElement("div", { className: "dropdown dropdown-end shrink-0" });
    const periodTrigger = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm gap-2 normal-case rounded-md bg-slate-100 text-slate-600 border-0 hover:bg-slate-200 min-h-9 h-9 px-3 transition-colors",
    }) as HTMLButtonElement;
    const calendarIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    calendarIcon.setAttribute("class", "w-4 h-4 shrink-0 text-slate-500");
    calendarIcon.setAttribute("viewBox", "0 0 24 24");
    calendarIcon.setAttribute("fill", "none");
    calendarIcon.setAttribute("stroke", "currentColor");
    calendarIcon.setAttribute("stroke-width", "1.5");
    calendarIcon.setAttribute("stroke-linecap", "round");
    calendarIcon.setAttribute("stroke-linejoin", "round");
    calendarIcon.innerHTML = '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><path d="M16 2v4M8 2v4M3 10h18"/>';
    periodTrigger.appendChild(calendarIcon);
    periodTrigger.appendChild(createElement("span", { className: "text-xs font-normal", text: periodLabel }));
    periodDropdown.appendChild(periodTrigger);
    const currentYearLabel = new Date().getFullYear();
    const periodOptions: { value: "last-year" | "this-year" | 1 | 2 | 3 | 4; label: string }[] = [
      { value: "last-year", label: "Last Year" },
      { value: "this-year", label: "This Year" },
      { value: 1, label: `Q1 - ${currentYearLabel}` },
      { value: 2, label: `Q2 - ${currentYearLabel}` },
      { value: 3, label: `Q3 - ${currentYearLabel}` },
      { value: 4, label: `Q4 - ${currentYearLabel}` },
    ];
    const periodMenu = createElement("ul", {
      className:
        "menu dropdown-content menu-sm z-[200] mt-2 min-w-[8rem] rounded-md bg-white border border-slate-200 shadow-lg p-1",
    });
    periodOptions.forEach(({ value, label }) => {
      const li = createElement("li", {});
      const btn = createElement("button", { type: "button", className: "text-xs text-slate-600", text: label }) as HTMLButtonElement;
      btn.addEventListener("click", () => {
        activeProjectFinancialsPeriod = value === "this-year" ? null : value;
        render();
      });
      li.appendChild(btn);
      periodMenu.appendChild(li);
    });
    periodDropdown.appendChild(periodMenu);
    periodTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = periodDropdown.classList.toggle("dropdown-open");
      if (isOpen) {
        const close = () => {
          periodDropdown.classList.remove("dropdown-open");
          document.removeEventListener("click", close);
        };
        setTimeout(() => document.addEventListener("click", close), 0);
      }
    });
    ptoActionsLeft.appendChild(logPtoBtn);
    ptoActionsLeft.appendChild(ptoReportToolbarBtn);
    controls.appendChild(ptoActionsLeft);
    controls.appendChild(periodDropdown);
    financialsBlock.appendChild(controls);

    // Team totals and previous period for change badges
    function sumForMonths(monthList: string[]): { rev: number; cost: number } {
      let rev = 0;
      let cost = 0;
      members.forEach((m) => {
        monthList.forEach((monthStr) => {
          const rc = getCalculatedRevAndCost(m, monthStr);
          rev += rc.rev;
          cost += rc.cost;
        });
      });
      return { rev, cost };
    }
    const prevQ = activeProjectFinancialsPeriod;
    const prevYear = currentYear - 1;
    const prevPeriodMonths: string[] =
      prevQ === "last-year"
        ? Array.from({ length: 12 }, (_, i) => `${currentYear - 2}-${String(i + 1).padStart(2, "0")}`)
        : prevQ == null
          ? Array.from({ length: 12 }, (_, i) => `${prevYear}-${String(i + 1).padStart(2, "0")}`)
          : prevQ === 1
            ? [10, 11, 12].map((m) => `${prevYear}-${String(m).padStart(2, "0")}`)
            : prevQ === 2
              ? [1, 2, 3].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
              : prevQ === 3
                ? [4, 5, 6].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`)
                : [7, 8, 9].map((m) => `${currentYear}-${String(m).padStart(2, "0")}`);
    const prevPeriodLabel =
      prevQ === "last-year"
        ? "year before"
        : prevQ == null
          ? "previous year"
          : prevQ === 1
            ? "Q4 last year"
            : prevQ === 2
              ? "Q1"
              : prevQ === 3
                ? "Q2"
                : "Q3";

    const { rev: totalRevenueAll, cost: totalCostAll } = sumForMonths(forecastMonths);
    const { rev: totalRevenuePrev, cost: totalCostPrev } = sumForMonths(prevPeriodMonths);

    const overallMarginPct =
      totalRevenueAll > 0
        ? (((totalRevenueAll - totalCostAll) / totalRevenueAll) * 100).toFixed(2) + "%"
        : "—";
    const overallRoiPct =
      totalCostAll > 0
        ? (((totalRevenueAll - totalCostAll) / totalCostAll) * 100).toFixed(2) + "%"
        : "—";

    const marginPrev =
      totalRevenuePrev > 0
        ? (((totalRevenuePrev - totalCostPrev) / totalRevenuePrev) * 100)
        : null;
    const roiPrev =
      totalCostPrev > 0 ? ((totalRevenuePrev - totalCostPrev) / totalCostPrev) * 100 : null;
    const marginCur = totalRevenueAll > 0 ? ((totalRevenueAll - totalCostAll) / totalRevenueAll) * 100 : null;
    const roiCur = totalCostAll > 0 ? ((totalRevenueAll - totalCostAll) / totalCostAll) * 100 : null;

    function pctChange(current: number, previous: number): string | null {
      if (previous === 0) return null;
      const pct = ((current - previous) / previous) * 100;
      return (pct >= 0 ? "↑ " : "↓ ") + pct.toFixed(1) + "%";
    }
    const revenueChange = pctChange(totalRevenueAll, totalRevenuePrev);
    const costChange = pctChange(totalCostAll, totalCostPrev);
    const marginChange =
      marginCur != null && marginPrev != null ? pctChange(marginCur, marginPrev) : null;
    const roiChange = roiCur != null && roiPrev != null ? pctChange(roiCur, roiPrev) : null;

    // Stats: same aesthetic as Portfolio Details (no wrapper border, grid of stat cells with compact layout)
    const finSvgNS = "http://www.w3.org/2000/svg";
    const finIconStroke = 'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
    function finIconRevenue(): SVGElement {
      /* Lucide banknote-arrow-up — https://lucide.dev/icons/banknote-arrow-up (ISC) */
      const svg = document.createElementNS(finSvgNS, "svg");
      svg.setAttribute("class", "w-5 h-5");
      svg.setAttribute("fill", "none");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.innerHTML = `<path ${finIconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${finIconStroke} d="M18 12h.01"/><path ${finIconStroke} d="M19 22v-6"/><path ${finIconStroke} d="m22 19-3-3-3 3"/><path ${finIconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${finIconStroke}/>`;
      return svg;
    }
    function finIconCost(): SVGElement {
      /* Lucide banknote-arrow-down — https://lucide.dev/icons/banknote-arrow-down (ISC) */
      const svg = document.createElementNS(finSvgNS, "svg");
      svg.setAttribute("class", "w-5 h-5");
      svg.setAttribute("fill", "none");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.innerHTML = `<path ${finIconStroke} d="M12 18H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5"/><path ${finIconStroke} d="m16 19 3 3 3-3"/><path ${finIconStroke} d="M18 12h.01"/><path ${finIconStroke} d="M19 16v6"/><path ${finIconStroke} d="M6 12h.01"/><circle cx="12" cy="12" r="2" fill="none" ${finIconStroke}/>`;
      return svg;
    }
    function finIconPercent(): SVGElement {
      /* Lucide hand-coins — https://lucide.dev/icons/hand-coins (ISC) */
      const svg = document.createElementNS(finSvgNS, "svg");
      svg.setAttribute("class", "w-5 h-5");
      svg.setAttribute("fill", "none");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.innerHTML = `<path ${finIconStroke} d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path ${finIconStroke} d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"/><path ${finIconStroke} d="m2 16 6 6"/><circle cx="16" cy="9" r="2.9" fill="none" ${finIconStroke}/><circle cx="6" cy="5" r="3" fill="none" ${finIconStroke}/>`;
      return svg;
    }
    function finIconChart(): SVGElement {
      const svg = document.createElementNS(finSvgNS, "svg");
      svg.setAttribute("class", "w-5 h-5");
      svg.setAttribute("fill", "none");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.innerHTML = `<path ${finIconStroke} d="M3 3v18h18M7 16v-4M12 16v-8M17 16V7"/>`;
      return svg;
    }

    function renderFinStat(
      title: string,
      value: string,
      change: string | null,
      vsLabel: string,
      icon: () => SVGElement,
      valueColor: string,
      invertChangeColor?: boolean,
    ): HTMLElement {
      const stat = createElement("div", {
        className: "p-5 min-w-0 h-full min-h-0 flex flex-row justify-between items-start gap-3",
      });
      const left = createElement("div", { className: "flex flex-col items-start min-w-0 flex-1" });
      left.appendChild(createElement("div", { className: "text-xs font-medium text-slate-600 truncate w-full", text: title }));
      const valueRow = createElement("div", { className: "flex items-baseline gap-2 flex-wrap mt-1" });
      const valueEl = createElement("span", { className: `text-lg font-bold text-slate-800 ${valueColor}`, text: value });
      valueRow.appendChild(valueEl);
      if (change !== null) {
        const isIncrease = change.startsWith("↑");
        const isGood = invertChangeColor ? !isIncrease : isIncrease;
        const badge = createElement("span", {
          className: `inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${isGood ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`,
          text: change,
        });
        valueRow.appendChild(badge);
      }
      left.appendChild(valueRow);
      if (vsLabel) {
        left.appendChild(createElement("div", { className: "text-xs text-slate-400 mt-1", text: vsLabel }));
      }
      stat.appendChild(left);
      const iconWrap = createElement("div", {
        className: "shrink-0 w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 [&_svg]:w-5 [&_svg]:h-5",
      });
      iconWrap.appendChild(icon());
      stat.appendChild(iconWrap);
      return stat;
    }

    const summaryBlock = createElement("div", {
      className: "mb-5 min-w-0",
    });
    const summaryGrid = createElement("div", {
      className: "grid grid-cols-2 lg:grid-cols-4 gap-3 min-w-0",
    });
    const finStatItems: { title: string; value: string; change: string | null; vsLabel: string; icon: () => SVGElement; valueColor: string; invertChangeColor?: boolean }[] = [
      { title: "Revenue", value: formatCurrency(totalRevenueAll), change: revenueChange, vsLabel: `vs. ${formatCurrency(totalRevenuePrev)} ${prevPeriodLabel}`, icon: finIconRevenue, valueColor: "text-success" },
      { title: "Total costs", value: formatCurrency(totalCostAll), change: costChange, vsLabel: `vs. ${formatCurrency(totalCostPrev)} ${prevPeriodLabel}`, icon: finIconCost, valueColor: "text-error", invertChangeColor: true },
      { title: "Operative Margin", value: overallMarginPct, change: marginChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: finIconPercent, valueColor: "text-slate-800" },
      { title: "ROI", value: overallRoiPct, change: roiChange, vsLabel: `vs. ${prevPeriodLabel}`, icon: finIconChart, valueColor: "text-slate-800" },
    ];
    finStatItems.forEach((item) => {
      const cell = createElement("div", {
        className: "rounded-none bg-white border border-slate-200/80 min-w-0 overflow-hidden",
      });
      cell.appendChild(renderFinStat(
        item.title,
        item.value,
        item.change,
        item.vsLabel,
        item.icon,
        item.valueColor,
        item.invertChangeColor,
      ));
      summaryGrid.appendChild(cell);
    });
    summaryBlock.appendChild(summaryGrid);
    if (members.length > 0) {
      financialsBlock.appendChild(summaryBlock);
    }

    const tableWrapper = createElement("div", {
      className:
        "mt-2 overflow-x-auto overflow-y-visible mb-4 rounded-md border border-slate-200 bg-white",
    });
    const table = createElement("table", { className: FORECAST_TABLE_FINANCIALS });

    const thead = document.createElement("thead");
    // Row 1: month names + working hours below each month (each month spans Rev + Cost)
    const monthRow = document.createElement("tr");
    for (let i = 0; i < 7; i++) {
      const th = document.createElement("th");
      th.className =
        "font-semibold text-slate-600 text-left border-b border-slate-200";
      monthRow.appendChild(th);
    }
    forecastMonths.forEach((monthStr) => {
      const [y, m] = monthStr.split("-").map(Number);
      const label = `${monthLabels[m - 1]} ${y}`;
      const workingHours = getWorkingHoursForMonth(monthStr);
      const th = document.createElement("th");
      th.colSpan = 2;
      th.className = "py-1.5 px-2 align-bottom text-center border-b border-slate-200 border-l border-slate-200";
      const top = document.createElement("div");
      top.className = "font-semibold text-slate-700";
      top.textContent = label;
      const bottom = document.createElement("div");
      bottom.className = "font-semibold text-slate-500 mt-0.5";
      bottom.textContent = `${workingHours} h`;
      bottom.title =
        "8h × weekdays; Jan 1 and Dec 25 excluded (e.g. Jan 2026: 21 days → 168 h, not 22 → 176 h)";
      th.appendChild(top);
      th.appendChild(bottom);
      monthRow.appendChild(th);
    });
    const totalsHeader = document.createElement("th");
    totalsHeader.colSpan = 4;
    totalsHeader.className =
      "text-center font-semibold text-slate-600 border border-slate-200 py-2 px-2.5";
    totalsHeader.textContent = "Totals & margins";
    monthRow.appendChild(totalsHeader);
    thead.appendChild(monthRow);
    const headerRow = document.createElement("tr");
    [
      { text: "Employee name", align: "center" },
      { text: "Mercer role", align: "center" },
      { text: "Billable", align: "center" },
      { text: "Team alloc. %", align: "center" },
      { text: "SOW alloc. %", align: "center" },
      { text: "Rate", align: "center" },
      { text: "Cost", align: "center" },
    ].forEach(({ text, align }) => {
      const th = document.createElement("th");
      th.textContent = text;
      th.className =
        "font-semibold text-slate-600 border-b border-slate-200 " +
        (align === "center" ? "text-center" : "text-left");
      headerRow.appendChild(th);
    });
    const revCostColClass = "min-w-[5.5rem] w-[5.5rem]";
    forecastMonths.forEach(() => {
      const thRev = document.createElement("th");
      thRev.textContent = "Rev";
      thRev.className =
        "font-normal text-slate-500 text-center border-l border-slate-200 " + revCostColClass;
      headerRow.appendChild(thRev);
      const thCost = document.createElement("th");
      thCost.textContent = "Cost";
      thCost.className = "font-normal text-slate-500 text-center " + revCostColClass;
      headerRow.appendChild(thCost);
    });
    ["Revenue", "Cost", "Operative Margin", "ROI"].forEach((text) => {
      const th = document.createElement("th");
      th.textContent = text;
      th.className =
        "forecast-totals-col font-semibold text-slate-500 text-center border-l border-slate-200 min-w-[4.5rem]";
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    activeMembers.forEach((member) => {
      const row = document.createElement("tr");
      row.appendChild(createCell(member.employeeName, "text-center"));
      row.appendChild(createCell(member.mercerRole, "text-center"));
      row.appendChild(createCell(member.billable, "text-center"));
      row.appendChild(
        createCell(
          member.teamAllocationPct != null ? String(member.teamAllocationPct) + "%" : "",
          "text-center tabular-nums",
        ),
      );
      row.appendChild(
        createCell(
          member.sowAllocationPct != null ? String(member.sowAllocationPct) + "%" : "",
          "text-center tabular-nums",
        ),
      );
      row.appendChild(createCell(formatCurrency(member.rate), "text-center"));
      row.appendChild(createCell(formatCurrency(member.cost), "text-center"));

      forecastMonths.forEach((monthStr) => {
        const ptoDed = getProjectPtoForecastDeductions(member, monthStr);
        const { rev, cost } = getCalculatedRevAndCost(member, monthStr);
        const revTd = document.createElement("td");
        revTd.className =
          "tabular-nums text-center border-l border-slate-200 text-slate-700 min-w-[5.5rem] w-[5.5rem]";
        revTd.textContent = formatCurrency(rev);
        if (ptoDed.rev > 0) {
          revTd.title = `Net after PTO — gross ${formatCurrency(rev + ptoDed.rev)}, PTO −${formatCurrency(ptoDed.rev)}`;
        }
        row.appendChild(revTd);
        const costTd = document.createElement("td");
        costTd.className = "tabular-nums text-center text-slate-700 min-w-[5.5rem] w-[5.5rem]";
        costTd.textContent = formatCurrency(cost);
        if (ptoDed.cost > 0) {
          costTd.title = `Net after PTO — gross ${formatCurrency(cost + ptoDed.cost)}, PTO −${formatCurrency(ptoDed.cost)}`;
        }
        row.appendChild(costTd);
      });
      let memberRev = 0;
      let memberCost = 0;
      forecastMonths.forEach((monthStr) => {
        const { rev, cost } = getCalculatedRevAndCost(member, monthStr);
        memberRev += rev;
        memberCost += cost;
      });
      const memberMargin =
        memberRev > 0 ? (((memberRev - memberCost) / memberRev) * 100).toFixed(2) + "%" : "—";
      const memberRoi =
        memberCost > 0 ? (((memberRev - memberCost) / memberCost) * 100).toFixed(2) + "%" : "—";
      const revTotalTd = document.createElement("td");
      revTotalTd.className =
        "forecast-totals-col border-l border-slate-200 bg-slate-50/80 text-right tabular-nums text-success font-medium";
      revTotalTd.textContent = formatCurrency(memberRev);
      row.appendChild(revTotalTd);
      const costTotalTd = document.createElement("td");
      costTotalTd.className =
        "forecast-totals-col border-l border-slate-200 bg-slate-50/80 text-right tabular-nums text-error font-medium";
      costTotalTd.textContent = formatCurrency(memberCost);
      row.appendChild(costTotalTd);
      const marginTd = document.createElement("td");
      marginTd.className =
        "forecast-totals-col border-l border-slate-200 bg-slate-50/80 text-center tabular-nums text-slate-700";
      marginTd.textContent = memberMargin;
      row.appendChild(marginTd);
      const roiTd = document.createElement("td");
      roiTd.className =
        "forecast-totals-col border-l border-slate-200 bg-slate-50/80 text-center tabular-nums text-slate-700";
      roiTd.textContent = memberRoi;
      row.appendChild(roiTd);
      tbody.appendChild(row);
    });

    // Revenue per month
    const revRow = document.createElement("tr");
    revRow.className = "forecast-summary-row font-medium";
    const revRowLabel = document.createElement("td");
    revRowLabel.colSpan = 7;
    revRowLabel.textContent = "Revenue per month";
    revRowLabel.className = "text-slate-600";
    revRow.appendChild(revRowLabel);
    forecastMonths.forEach((monthStr) => {
      let totalRev = 0;
      activeMembers.forEach((m) => {
        totalRev += getCalculatedRevAndCost(m, monthStr).rev;
      });
      const td = document.createElement("td");
      td.colSpan = 2;
      td.textContent = formatCurrency(totalRev);
      td.className = "border-l border-slate-200 text-success font-medium text-center tabular-nums";
      revRow.appendChild(td);
    });
    revRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    revRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    revRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    revRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    tbody.appendChild(revRow);

    const costRow = document.createElement("tr");
    costRow.className = "forecast-summary-row font-medium";
    const costRowLabel = document.createElement("td");
    costRowLabel.colSpan = 7;
    costRowLabel.textContent = "Cost per month";
    costRowLabel.className = "text-slate-600";
    costRow.appendChild(costRowLabel);
    forecastMonths.forEach((monthStr) => {
      let totalCost = 0;
      activeMembers.forEach((m) => {
        totalCost += getCalculatedRevAndCost(m, monthStr).cost;
      });
      const td = document.createElement("td");
      td.colSpan = 2;
      td.textContent = formatCurrency(totalCost);
      td.className = "border-l border-slate-200 text-error font-medium text-center tabular-nums";
      costRow.appendChild(td);
    });
    costRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    costRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    costRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    costRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    tbody.appendChild(costRow);

    const marginRow = document.createElement("tr");
    marginRow.className = "forecast-summary-row font-medium";
    const marginRowLabel = document.createElement("td");
    marginRowLabel.colSpan = 7;
    marginRowLabel.textContent = "Operative Margin %";
    marginRowLabel.className = "text-slate-600";
    marginRow.appendChild(marginRowLabel);
    forecastMonths.forEach((monthStr) => {
      let totalRev = 0;
      let totalCost = 0;
      activeMembers.forEach((m) => {
        const { rev, cost } = getCalculatedRevAndCost(m, monthStr);
        totalRev += rev;
        totalCost += cost;
      });
      const pct = totalRev > 0 ? (((totalRev - totalCost) / totalRev) * 100).toFixed(2) : "—";
      const td = document.createElement("td");
      td.colSpan = 2;
      td.textContent = pct + "%";
      td.className = "border-l border-slate-200 text-center tabular-nums text-slate-700";
      marginRow.appendChild(td);
    });
    marginRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    marginRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    marginRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    marginRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    tbody.appendChild(marginRow);

    const roiRow = document.createElement("tr");
    roiRow.className = "forecast-summary-row font-medium";
    const roiRowLabel = document.createElement("td");
    roiRowLabel.colSpan = 7;
    roiRowLabel.textContent = "ROI %";
    roiRowLabel.className = "text-slate-600";
    roiRow.appendChild(roiRowLabel);
    forecastMonths.forEach((monthStr) => {
      let totalRev = 0;
      let totalCost = 0;
      activeMembers.forEach((m) => {
        const { rev, cost } = getCalculatedRevAndCost(m, monthStr);
        totalRev += rev;
        totalCost += cost;
      });
      const roi = totalCost > 0 ? (((totalRev - totalCost) / totalCost) * 100).toFixed(2) : "—";
      const td = document.createElement("td");
      td.colSpan = 2;
      td.textContent = roi + "%";
      td.className = "border-l border-slate-200 text-center tabular-nums text-slate-700";
      roiRow.appendChild(td);
    });
    roiRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    roiRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    roiRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    roiRow.appendChild(createCell("", "forecast-totals-col border-l border-slate-200 text-center"));
    tbody.appendChild(roiRow);

    const totalRow = document.createElement("tr");
    totalRow.className = "forecast-summary-row forecast-total-row font-semibold border-t-2 border-slate-200";
    const totalLabel = document.createElement("td");
    totalLabel.colSpan = 7;
    totalLabel.textContent = "Totals";
    totalLabel.className = "text-slate-700";
    totalRow.appendChild(totalLabel);
    forecastMonths.forEach(() => {
      totalRow.appendChild(createCell("", "border-l border-slate-200 text-center"));
      totalRow.appendChild(createCell("", "text-center"));
    });
    const totalRevTd = document.createElement("td");
    totalRevTd.className =
      "forecast-totals-col border-l border-slate-200 text-success font-semibold text-center tabular-nums";
    totalRevTd.textContent = formatCurrency(totalRevenueAll);
    totalRow.appendChild(totalRevTd);
    const totalCostTd = document.createElement("td");
    totalCostTd.className =
      "forecast-totals-col border-l border-slate-200 text-error font-semibold text-center tabular-nums";
    totalCostTd.textContent = formatCurrency(totalCostAll);
    totalRow.appendChild(totalCostTd);
    const totalMarginTd = document.createElement("td");
    totalMarginTd.className =
      "forecast-totals-col border-l border-slate-200 text-center tabular-nums font-semibold text-slate-700";
    totalMarginTd.textContent = overallMarginPct;
    totalRow.appendChild(totalMarginTd);
    const totalRoiTd = document.createElement("td");
    totalRoiTd.className =
      "forecast-totals-col border-l border-slate-200 text-center tabular-nums font-semibold text-slate-700";
    totalRoiTd.textContent = overallRoiPct;
    totalRow.appendChild(totalRoiTd);
    tbody.appendChild(totalRow);

    table.appendChild(tbody);
    tableWrapper.appendChild(table);

    if (members.length === 0) {
      financialsBlock.appendChild(
        createElement("p", {
          className: "mt-1.5 text-[0.78rem] text-slate-500",
          text: "Add team members in the Halo Resources tab to build the forecast.",
        }),
      );
    } else {
      financialsBlock.appendChild(tableWrapper);
    }

    wrap.appendChild(financialsBlock);
    return wrap;
  }

  // Halo Resources tab (default)
  const teamHeaderRow = createElement("div", { className: "flex items-center justify-between gap-3" });
  const teamHeading = createElement("h3", {
    className: "m-0 mb-0.5 text-sm font-semibold text-slate-600",
    text: "Halo Resources",
  });
  const addMemberBtn = createElement("button", {
    className: BTN_PRIMARY_SM,
    text: "Add",
  }) as HTMLButtonElement;
  addMemberBtn.type = "button";
  teamHeaderRow.appendChild(teamHeading);
  teamHeaderRow.appendChild(addMemberBtn);
  wrap.appendChild(teamHeaderRow);

  function openTeamMemberModal(existingMember?: ProjectTeamMember) {
      const overlay = createModalOverlay();
      const modal = createModalBox("border-0");
      modal.classList.add("overflow-visible");
      modal.addEventListener("click", (e) => e.stopPropagation());

    const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
    const modalTitle = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: existingMember ? "Edit Resource" : "Add Resource",
    });
    const closeBtn = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
    closeBtn.type = "button";
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);

    const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
    modal.appendChild(separator);

    const modalBody = createElement("div", {});

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });

    // Build form inside modal (same layout as Add Stakeholder: label left, input right)
    const rowClass = "flex items-center gap-3 w-full";
    const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-28";
    const inputClass = "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

    const teamForm = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;

    const employeeGroup = createElement("div", { className: rowClass });
    const employeeLabel = createElement("label", { className: labelClass, text: "Employee name" }) as HTMLLabelElement;
    employeeLabel.htmlFor = "modal-team-employee";
    const employeeInput = createElement("input") as HTMLInputElement;
    employeeInput.id = "modal-team-employee";
    employeeInput.name = "employeeName";
    employeeInput.autocomplete = "off";
    employeeInput.className = inputClass;
    employeeInput.type = "text";
    employeeInput.required = true;
    employeeGroup.appendChild(employeeLabel);
    employeeGroup.appendChild(employeeInput);

    const employeeFieldWrap = createElement("div", { className: "relative overflow-visible" });
    employeeFieldWrap.appendChild(employeeGroup);

    const roleGroup = createElement("div", { className: rowClass });
    const roleLabel = createElement("label", { className: labelClass, text: "Mercer role" }) as HTMLLabelElement;
    roleLabel.htmlFor = "modal-team-role";
    const roleInput = createElement("input") as HTMLInputElement;
    roleInput.id = "modal-team-role";
    roleInput.name = "mercerRole";
    roleInput.autocomplete = "off";
    roleInput.className = inputClass;
    roleInput.type = "text";
    roleInput.required = true;
    roleGroup.appendChild(roleLabel);
    roleGroup.appendChild(roleInput);

    const teamAllocGroup = createElement("div", { className: rowClass });
    const teamAllocLabel = createElement("label", { className: labelClass, text: "Team allocation (%)" }) as HTMLLabelElement;
    teamAllocLabel.htmlFor = "modal-team-teamalloc";
    const teamAllocInput = createElement("input") as HTMLInputElement;
    teamAllocInput.id = "modal-team-teamalloc";
    teamAllocInput.name = "teamAllocationPct";
    teamAllocInput.className = inputClass;
    teamAllocInput.type = "number";
    teamAllocInput.min = "0";
    teamAllocInput.max = "100";
    teamAllocInput.step = "5";
    teamAllocInput.required = true;
    teamAllocGroup.appendChild(teamAllocLabel);
    teamAllocGroup.appendChild(teamAllocInput);

    const sowAllocGroup = createElement("div", { className: rowClass });
    const sowAllocLabel = createElement("label", { className: labelClass, text: "SOW allocation (%)" }) as HTMLLabelElement;
    sowAllocLabel.htmlFor = "modal-team-sowalloc";
    const sowAllocInput = createElement("input") as HTMLInputElement;
    sowAllocInput.id = "modal-team-sowalloc";
    sowAllocInput.name = "sowAllocationPct";
    sowAllocInput.className = inputClass;
    sowAllocInput.type = "number";
    sowAllocInput.min = "0";
    sowAllocInput.max = "100";
    sowAllocInput.step = "5";
    sowAllocInput.required = true;
    sowAllocGroup.appendChild(sowAllocLabel);
    sowAllocGroup.appendChild(sowAllocInput);

    const billableGroup = createElement("div", { className: rowClass });
    const billableLabel = createElement("label", { className: labelClass, text: "Billable" }) as HTMLLabelElement;
    billableLabel.htmlFor = "modal-team-billable-display";
    const billableDisplay = createElement("div", {
      id: "modal-team-billable-display",
      className:
        inputClass +
        " cursor-default bg-slate-100 text-slate-700 select-none pointer-events-none tabular-nums",
      text: "No",
    });
    billableDisplay.title = "Automatic: Yes when SOW allocation % > 0; otherwise No.";
    billableGroup.appendChild(billableLabel);
    billableGroup.appendChild(billableDisplay);

    function syncBillableFromSow(): void {
      const sow = Number(sowAllocInput.value || "0");
      billableDisplay.textContent = sow > 0 ? "Yes" : "No";
    }
    sowAllocInput.addEventListener("input", syncBillableFromSow);
    sowAllocInput.addEventListener("change", syncBillableFromSow);

    const rateGroup = createElement("div", { className: rowClass });
    const rateLabel = createElement("label", { className: labelClass, text: "Rate" }) as HTMLLabelElement;
    rateLabel.htmlFor = "modal-team-rate";
    const rateInput = createElement("input") as HTMLInputElement;
    rateInput.id = "modal-team-rate";
    rateInput.name = "rate";
    rateInput.className = inputClass + " tabular-nums";
    rateInput.type = "text";
    rateInput.inputMode = "decimal";
    rateInput.autocomplete = "off";
    rateInput.placeholder = "";
    rateInput.required = true;
    rateGroup.appendChild(rateLabel);
    rateGroup.appendChild(rateInput);

    const costGroup = createElement("div", { className: rowClass });
    const costLabel = createElement("label", { className: labelClass, text: "Cost" }) as HTMLLabelElement;
    costLabel.htmlFor = "modal-team-cost";
    const costInput = createElement("input") as HTMLInputElement;
    costInput.id = "modal-team-cost";
    costInput.name = "cost";
    costInput.className = inputClass;
    costInput.type = "number";
    costInput.step = "0.01";
    costInput.required = true;
    costGroup.appendChild(costLabel);
    costGroup.appendChild(costInput);

    const startDateGroup = createElement("div", { className: rowClass });
    const startDateLabel = createElement("label", { className: labelClass, text: "Assignment start date" }) as HTMLLabelElement;
    startDateLabel.htmlFor = "modal-team-startdate";
    const startDateInput = createElement("input") as HTMLInputElement;
    startDateInput.id = "modal-team-startdate";
    startDateInput.name = "assignmentStartDate";
    startDateInput.className = inputClass;
    startDateInput.type = "date";
    startDateInput.required = true;
    startDateGroup.appendChild(startDateLabel);
    startDateGroup.appendChild(startDateInput);

    const endDateGroup = createElement("div", { className: rowClass });
    const endDateLabel = createElement("label", { className: labelClass, text: "Assignment end date" }) as HTMLLabelElement;
    endDateLabel.htmlFor = "modal-team-enddate";
    const endDateInput = createElement("input") as HTMLInputElement;
    endDateInput.id = "modal-team-enddate";
    endDateInput.name = "assignmentEndDate";
    endDateInput.className = inputClass;
    endDateInput.type = "date";
    endDateInput.required = true;
    endDateGroup.appendChild(endDateLabel);
    endDateGroup.appendChild(endDateInput);

    const teamActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
    const saveMemberBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: existingMember ? "Save" : "Add",
    }) as HTMLButtonElement;
    saveMemberBtn.type = "submit";
    const clearMemberBtn = createElement("button", {
      className: BTN_GHOST_SM,
      text: "Clear",
    }) as HTMLButtonElement;
    clearMemberBtn.type = "button";
    teamActions.appendChild(saveMemberBtn);
    teamActions.appendChild(clearMemberBtn);

    teamForm.appendChild(employeeFieldWrap);
    teamForm.appendChild(roleGroup);
    teamForm.appendChild(teamAllocGroup);
    teamForm.appendChild(sowAllocGroup);
    teamForm.appendChild(billableGroup);
    teamForm.appendChild(rateGroup);
    teamForm.appendChild(costGroup);
    teamForm.appendChild(startDateGroup);
    teamForm.appendChild(endDateGroup);
    teamForm.appendChild(teamActions);

    const suggestionsInfo =
      resources.length === 0
        ? createElement("p", {
            className: "my-2 text-sm text-slate-500",
            text: "No predefined resources yet. You can create them in Admin · Resources.",
          })
        : null;

    const suggestionsContainer = createElement("div", {
      className: "absolute left-0 right-0 top-full z-20 mt-0.5",
    });
    const suggestionsList = createElement("div", {
      className:
        "rounded-md border border-slate-200 bg-white shadow-lg py-1 max-h-48 overflow-auto hidden typeahead-list",
    });
    suggestionsContainer.appendChild(suggestionsList);
    employeeFieldWrap.appendChild(suggestionsContainer);

    // Prefill if editing
    if (existingMember) {
      employeeInput.value = existingMember.employeeName;
      roleInput.value = existingMember.mercerRole;
      teamAllocInput.value = String(existingMember.teamAllocationPct ?? "");
      sowAllocInput.value = String(existingMember.sowAllocationPct ?? "");
      rateInput.value = formatCurrency(Number(existingMember.rate ?? 0));
      costInput.value = String(existingMember.cost ?? "");
      startDateInput.value = existingMember.assignmentStartDate ?? "";
      endDateInput.value = existingMember.assignmentEndDate ?? "";
      syncBillableFromSow();
    } else {
      syncBillableFromSow();
    }


    function clearSuggestions() {
      suggestionsList.innerHTML = "";
      suggestionsList.classList.add("hidden");
      suggestionsList.classList.remove("block");
    }

    function showSuggestions(query: string) {
      suggestionsList.innerHTML = "";
      const trimmed = query.trim().toLowerCase();
      if (!trimmed) {
        clearSuggestions();
        return;
      }
      const matches = resources.filter((r) =>
        r.name.toLowerCase().includes(trimmed),
      );
      if (matches.length === 0) {
        clearSuggestions();
        return;
      }

      matches.slice(0, 8).forEach((resource) => {
        const item = createElement("button", {
          className:
            "w-full text-left text-xs text-slate-700 py-2 px-3 hover:bg-slate-50 border-0 bg-transparent transition-colors",
          text: `${resource.name} · ${resource.mercerRole || "No role"}`,
        }) as HTMLButtonElement;
        item.type = "button";
        item.addEventListener("click", (e) => {
          e.preventDefault();
          employeeInput.value = resource.name;
          roleInput.value = resource.mercerRole;
          rateInput.value = formatCurrency(Number(resource.defaultRate ?? 0));
          syncBillableFromSow();
          clearSuggestions();
          employeeInput.focus();
        });
        suggestionsList.appendChild(item);
      });

      suggestionsList.classList.remove("hidden");
      suggestionsList.classList.add("block");
    }

    employeeInput.addEventListener("input", () => {
      showSuggestions(employeeInput.value);
    });

    employeeInput.addEventListener("blur", () => {
      setTimeout(() => {
        clearSuggestions();
      }, 150);
    });


    teamForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const employeeName = employeeInput.value.trim();
      const mercerRole = roleInput.value.trim();
      const teamAllocationPct = Number(teamAllocInput.value || "0");
      const sowAllocationPct = Number(sowAllocInput.value || "0");
      const billable: "Yes" | "No" = sowAllocationPct > 0 ? "Yes" : "No";
      const rate = parseCurrencyInputToNumber(rateInput.value);
      const existingId = existingMember?.id ?? null;
      const cost = Number(costInput.value || "0");
      const assignmentStartDate = startDateInput.value.trim() || null;
      const assignmentEndDate = endDateInput.value.trim() || null;

      if (!employeeName) {
        alert("Please enter an employee name.");
        return;
      }

      if (existingId != null) {
        if (!supabase) {
          projectTeamMembers = projectTeamMembers.map((m) =>
            m.id === existingId
              ? {
                  ...m,
                  employeeName,
                  mercerRole,
                  billable,
                  teamAllocationPct,
                  sowAllocationPct,
                  rate,
                  cost,
                  assignmentStartDate,
                  assignmentEndDate,
                }
              : m,
          );
        } else {
          const { error } = await supabase
            .from("project_team_members")
            .update({
              employee_name: employeeName,
              mercer_role: mercerRole,
              billable,
              team_allocation_pct: teamAllocationPct,
              sow_allocation_pct: sowAllocationPct,
              rate,
              cost,
              assignment_start_date: assignmentStartDate,
              assignment_end_date: assignmentEndDate,
            })
            .eq("id", existingId);
          if (error) {
            alert(`Error updating team member: ${error.message}`);
            return;
          }

          projectTeamMembers = projectTeamMembers.map((m) =>
            m.id === existingId
              ? {
                  ...m,
                  employeeName,
                  mercerRole,
                  billable,
                  teamAllocationPct,
                  sowAllocationPct,
                  rate,
                  cost,
                  assignmentStartDate,
                  assignmentEndDate,
                }
              : m,
          );
        }
      } else {
        if (!supabase) {
          const newMember: ProjectTeamMember = {
            id: teamMemberIdCounter++,
            projectId: project.id,
            employeeName,
            mercerRole,
            billable,
            teamAllocationPct,
            sowAllocationPct,
            rate,
            cost,
            assignmentStartDate,
            assignmentEndDate,
          };
          projectTeamMembers.push(newMember);
        } else {
          const { data, error } = await supabase
            .from("project_team_members")
            .insert({
              project_id: project.id,
              employee_name: employeeName,
              mercer_role: mercerRole,
              billable,
              team_allocation_pct: teamAllocationPct,
              sow_allocation_pct: sowAllocationPct,
              rate,
              cost,
              assignment_start_date: assignmentStartDate,
              assignment_end_date: assignmentEndDate,
            })
            .select(
              "id, project_id, employee_name, mercer_role, billable, team_allocation_pct, sow_allocation_pct, rate, cost, assignment_start_date, assignment_end_date",
            )
            .single();
          if (error || !data) {
            alert(`Error creating team member: ${error?.message ?? "Unknown error"}`);
            return;
          }
          projectTeamMembers.push({
            id: data.id,
            projectId: data.project_id,
            employeeName: data.employee_name,
            mercerRole: data.mercer_role,
            billable: data.billable as "Yes" | "No",
            teamAllocationPct: data.team_allocation_pct,
            sowAllocationPct: data.sow_allocation_pct,
            rate: data.rate,
            cost: data.cost ?? 0,
            assignmentStartDate: data.assignment_start_date ?? null,
            assignmentEndDate: data.assignment_end_date ?? null,
          });
        }
      }

      closeModal();
      render();
    });

    clearMemberBtn.addEventListener("click", () => {
      employeeInput.value = "";
      roleInput.value = "";
      teamAllocInput.value = "";
      sowAllocInput.value = "";
      rateInput.value = "";
      costInput.value = "";
      startDateInput.value = "";
      endDateInput.value = "";
      syncBillableFromSow();
      employeeInput.focus();
    });

    modalBody.appendChild(teamForm);
    if (suggestionsInfo) {
      modalBody.appendChild(suggestionsInfo);
    }
    modal.appendChild(modalBody);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    employeeInput.focus();
  }

  addMemberBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openTeamMemberModal();
  }, true);

  const projectMembers = projectTeamMembers.filter((m) => m.projectId === project.id);

  const tmSortKey = teamMembersSortKey;
  const tmSortDir = teamMembersSortDir;
  const sortedMembers = [...projectMembers].sort((a, b) => {
    let cmp = 0;
    if (tmSortKey === "employeeName") cmp = (a.employeeName ?? "").localeCompare(b.employeeName ?? "");
    else if (tmSortKey === "mercerRole") cmp = (a.mercerRole ?? "").localeCompare(b.mercerRole ?? "");
    else if (tmSortKey === "billable") cmp = (a.billable ?? "").localeCompare(b.billable ?? "");
    else if (tmSortKey === "teamAllocation") cmp = (a.teamAllocationPct ?? 0) - (b.teamAllocationPct ?? 0);
    else if (tmSortKey === "sowAllocation") cmp = (a.sowAllocationPct ?? 0) - (b.sowAllocationPct ?? 0);
    else if (tmSortKey === "rate") cmp = (a.rate ?? 0) - (b.rate ?? 0);
    else if (tmSortKey === "cost") cmp = (a.cost ?? 0) - (b.cost ?? 0);
    else if (tmSortKey === "startDate") cmp = (a.assignmentStartDate ?? "").localeCompare(b.assignmentStartDate ?? "");
    else cmp = (a.assignmentEndDate ?? "").localeCompare(b.assignmentEndDate ?? "");
    return tmSortDir === "asc" ? cmp : -cmp;
  });

  const totalTeamMembers = sortedMembers.length;
  const totalTeamMemberPages = Math.max(1, Math.ceil(totalTeamMembers / TEAM_MEMBERS_PAGE_SIZE));
  const teamMemberPage = Math.min(Math.max(0, teamMembersPage), totalTeamMemberPages - 1);
  const pageList = sortedMembers.slice(
    teamMemberPage * TEAM_MEMBERS_PAGE_SIZE,
    (teamMemberPage + 1) * TEAM_MEMBERS_PAGE_SIZE,
  );

  const teamCellClass = "text-xs text-slate-500 py-1.5";
  const tableWrapper = createElement("div", {
    className: "mt-0.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const teamHeaderCols: { key: typeof tmSortKey; label: string; align?: "right" }[] = [
    { key: "employeeName", label: "Employee name" },
    { key: "mercerRole", label: "Mercer role" },
    { key: "billable", label: "Billable" },
    { key: "teamAllocation", label: "Team allocation" },
    { key: "sowAllocation", label: "SOW allocation" },
    { key: "rate", label: "Rate", align: "right" },
    { key: "cost", label: "Cost", align: "right" },
    { key: "startDate", label: "Start date" },
    { key: "endDate", label: "End date" },
  ];
  teamHeaderCols.forEach(({ key, label, align }) => {
    const th = document.createElement("th");
    th.className =
      "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100" +
      (align === "right" ? " text-right" : "");
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5" + (align === "right" ? " justify-end" : "");
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(tmSortKey === key, tmSortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      teamMembersSortKey = key;
      teamMembersSortDir = tmSortKey === key && tmSortDir === "asc" ? "desc" : "asc";
      teamMembersPage = 0;
      render();
    });
    headerRow.appendChild(th);
  });
  const actionsTh = document.createElement("th");
  actionsTh.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
  actionsTh.textContent = "Actions";
  headerRow.appendChild(actionsTh);
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  if (sortedMembers.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 10;
    td.className = teamCellClass + " text-slate-500";
    td.textContent = "No team members yet. Add at least one using the \"Add team member\" button.";
    tr.appendChild(td);
    tbody.appendChild(tr);
  } else {
  pageList.forEach((member) => {
    const row = document.createElement("tr");
    row.className = "border-slate-100";

    const nameTd = document.createElement("td");
    nameTd.className = teamCellClass + " font-medium text-slate-700";
    nameTd.textContent = member.employeeName;
    row.appendChild(nameTd);

    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: member.mercerRole || "—" }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: member.billable }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: `${member.teamAllocationPct || 0}%` }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: `${member.sowAllocationPct || 0}%` }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600 text-right", text: formatCurrency(member.rate) }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600 text-right", text: formatCurrency(member.cost ?? 0) }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: member.assignmentStartDate ?? "—" }));
    row.appendChild(createElement("td", { className: teamCellClass + " text-slate-600", text: member.assignmentEndDate ?? "—" }));

    const actionsTd = document.createElement("td");
    actionsTd.className = "py-1.5 text-center whitespace-nowrap";
    const actionsWrap = document.createElement("div");
    actionsWrap.className = "flex items-center justify-center gap-2";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
    editBtn.setAttribute("aria-label", "Edit");
    const eyeSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    eyeSvg.setAttribute("class", "w-4 h-4");
    eyeSvg.setAttribute("viewBox", "0 0 24 24");
    eyeSvg.setAttribute("fill", "none");
    eyeSvg.setAttribute("stroke", "currentColor");
    eyeSvg.setAttribute("stroke-width", "2");
    eyeSvg.setAttribute("stroke-linecap", "round");
    eyeSvg.setAttribute("stroke-linejoin", "round");
    eyeSvg.innerHTML = "<path d=\"M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>";
    editBtn.appendChild(eyeSvg);
    editBtn.addEventListener("click", () => openTeamMemberModal(member));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-error hover:text-error hover:bg-red-50 border-0";
    deleteBtn.setAttribute("aria-label", "Remove");
    const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    trashSvg.setAttribute("class", "w-4 h-4");
    trashSvg.setAttribute("viewBox", "0 0 24 24");
    trashSvg.setAttribute("fill", "none");
    trashSvg.setAttribute("stroke", "currentColor");
    trashSvg.setAttribute("stroke-width", "2");
    trashSvg.setAttribute("stroke-linecap", "round");
    trashSvg.setAttribute("stroke-linejoin", "round");
    trashSvg.innerHTML = "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
    deleteBtn.appendChild(trashSvg);
    deleteBtn.addEventListener("click", async () => {
      const confirmed = await openConfirmModal({
        title: "Remove team member?",
        message: "Are you sure you want to remove this team member from the project?",
        confirmLabel: "Remove",
        danger: true,
      });
      if (!confirmed) return;
      if (supabase) {
        const { error } = await supabase.from("project_team_members").delete().eq("id", member.id);
        if (error) {
          alert(`Error deleting team member: ${error.message}`);
          return;
        }
      }
      projectTeamMembers = projectTeamMembers.filter((m) => m.id !== member.id);
      render();
    });

    actionsWrap.appendChild(editBtn);
    actionsWrap.appendChild(deleteBtn);
    actionsTd.appendChild(actionsWrap);
    row.appendChild(actionsTd);
    tbody.appendChild(row);
  });
  }

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  wrap.appendChild(tableWrapper);

  {
    const paginationBar = createElement("div", {
      className: "flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500",
    });
    const start = totalTeamMembers === 0 ? 0 : teamMemberPage * TEAM_MEMBERS_PAGE_SIZE + 1;
    const end = totalTeamMembers === 0 ? 0 : Math.min((teamMemberPage + 1) * TEAM_MEMBERS_PAGE_SIZE, totalTeamMembers);
    paginationBar.appendChild(
      createElement("span", {
        text: totalTeamMembers === 0 ? "Showing 0 of 0" : `Showing ${start}-${end} of ${totalTeamMembers}`,
      }),
    );
    const navWrap = createElement("div", { className: "flex items-center gap-1" });
    const prevBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
      text: "‹",
    }) as HTMLButtonElement;
    prevBtn.disabled = teamMemberPage <= 0;
    prevBtn.addEventListener("click", () => {
      if (teamMemberPage > 0) {
        teamMembersPage = teamMemberPage - 1;
        render();
      }
    });
    const nextBtn = createElement("button", {
      type: "button",
      className:
        "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
      text: "›",
    }) as HTMLButtonElement;
    nextBtn.disabled = teamMemberPage >= totalTeamMemberPages - 1;
    nextBtn.addEventListener("click", () => {
      if (teamMemberPage < totalTeamMemberPages - 1) {
        teamMembersPage = teamMemberPage + 1;
        render();
      }
    });
    navWrap.appendChild(prevBtn);
    navWrap.appendChild(nextBtn);
    paginationBar.appendChild(navWrap);
    wrap.appendChild(paginationBar);
  }

  return wrap;
}

function renderResourcesSection(): HTMLElement {
  const section = createElement("section");

  const headerRow = createElement("div", {
    className: "flex flex-row items-start justify-end gap-3 mt-[-1.5rem] mb-1",
  });
  const addBtn = createElement("button", {
    className: BTN_PRIMARY_SM,
    text: "Add",
  }) as HTMLButtonElement;
  addBtn.type = "button";
  headerRow.appendChild(addBtn);
  section.appendChild(headerRow);

  function openResourceModal(existing?: Resource) {
    const overlay = createModalOverlay();
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());

    const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-3" });
    const modalTitle = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: existing ? "Edit Resource" : "Add Resource",
    });
    const closeBtn = createElement("button", { className: BTN_MODAL_CLOSE, text: "×" }) as HTMLButtonElement;
    closeBtn.type = "button";
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);

    const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
    modal.appendChild(separator);

    const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;
    const rowClass = "flex items-center gap-3 w-full";
    const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-24";
    const inputClass = "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

    const nameGroup = createElement("div", { className: rowClass });
    const nameLabel = createElement("label", { className: labelClass, text: "Name" }) as HTMLLabelElement;
    nameLabel.htmlFor = "modal-res-name";
    const nameInput = createElement("input") as HTMLInputElement;
    nameInput.id = "modal-res-name";
    nameInput.name = "name";
    nameInput.autocomplete = "off";
    nameInput.className = inputClass;
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.value = existing?.name ?? "";
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    const roleGroup = createElement("div", { className: rowClass });
    const roleLabel = createElement("label", { className: labelClass, text: "Mercer role" }) as HTMLLabelElement;
    roleLabel.htmlFor = "modal-res-role";
    const roleInput = createElement("input") as HTMLInputElement;
    roleInput.id = "modal-res-role";
    roleInput.name = "mercerRole";
    roleInput.autocomplete = "off";
    roleInput.className = inputClass;
    roleInput.type = "text";
    roleInput.value = existing?.mercerRole ?? "";
    roleGroup.appendChild(roleLabel);
    roleGroup.appendChild(roleInput);

    const emailGroup = createElement("div", { className: rowClass });
    const emailLabel = createElement("label", { className: labelClass, text: "Halo email" }) as HTMLLabelElement;
    emailLabel.htmlFor = "modal-res-email";
    const emailInput = createElement("input") as HTMLInputElement;
    emailInput.id = "modal-res-email";
    emailInput.name = "haloEmail";
    emailInput.autocomplete = "off";
    emailInput.placeholder = "";
    emailInput.className = inputClass;
    emailInput.type = "email";
    emailInput.inputMode = "email";
    emailInput.value = existing?.haloEmail ?? "";
    emailInput.addEventListener("blur", () => {
      const v = emailInput.value.trim();
      if (v) emailInput.value = v.toLowerCase();
    });
    emailGroup.appendChild(emailLabel);
    emailGroup.appendChild(emailInput);

    const rateGroup = createElement("div", { className: rowClass });
    const rateLabel = createElement("label", { className: labelClass, text: "Default rate" }) as HTMLLabelElement;
    rateLabel.htmlFor = "modal-res-rate";
    const rateInput = createElement("input") as HTMLInputElement;
    rateInput.id = "modal-res-rate";
    rateInput.name = "defaultRate";
    rateInput.className = inputClass;
    rateInput.type = "number";
    rateInput.min = "0";
    rateInput.step = "1";
    rateInput.value = String(existing?.defaultRate ?? "");
    rateGroup.appendChild(rateLabel);
    rateGroup.appendChild(rateInput);

    const formActions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
    const cancelBtn = createElement("button", { className: BTN_OUTLINE_SM, text: "Cancel" }) as HTMLButtonElement;
    cancelBtn.type = "button";
    const submitBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: existing ? "Save" : "Add",
    }) as HTMLButtonElement;
    submitBtn.type = "submit";
    formActions.appendChild(cancelBtn);
    formActions.appendChild(submitBtn);

    form.appendChild(nameGroup);
    form.appendChild(roleGroup);
    form.appendChild(emailGroup);
    form.appendChild(rateGroup);
    form.appendChild(formActions);
    modal.appendChild(form);
    overlay.appendChild(modal);

    function closeModal() {
      overlay.remove();
    }
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeModal();
    });
    closeBtn.addEventListener("click", closeModal);
    cancelBtn.addEventListener("click", closeModal);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = nameInput.value.trim();
      const mercerRole = roleInput.value.trim();
      const haloEmail = emailInput.value.trim() || null;
      const defaultRate = Number(rateInput.value || "0");

      if (!name) {
        alert("Please enter a resource name.");
        return;
      }

      if (existing) {
        if (!supabase) {
          resources = resources.map((r) =>
            r.id === existing.id ? { ...r, name, mercerRole, defaultRate, haloEmail } : r,
          );
        } else {
          const { error } = await supabase
            .from("resources")
            .update({
              name,
              mercer_role: mercerRole,
              default_rate: defaultRate,
              halo_email: haloEmail,
            })
            .eq("id", existing.id);
          if (error) {
            alert(`Error updating resource: ${error.message}`);
            return;
          }

          resources = resources.map((r) =>
            r.id === existing.id ? { ...r, name, mercerRole, defaultRate, haloEmail } : r,
          );
        }
      } else {
        if (!supabase) {
          resources.push({
            id: resourceIdCounter++,
            name,
            mercerRole,
            defaultRate,
            haloEmail,
          });
        } else {
          const { data, error } = await supabase
            .from("resources")
            .insert({
              name,
              mercer_role: mercerRole,
              default_rate: defaultRate,
              halo_email: haloEmail,
            })
            .select("id, name, mercer_role, default_rate, halo_email")
            .single();
          if (error || !data) {
            alert(`Error creating resource: ${error?.message ?? "Unknown error"}`);
            return;
          }
          resources.push({
            id: data.id,
            name: data.name,
            mercerRole: data.mercer_role,
            defaultRate: data.default_rate,
            haloEmail: data.halo_email ?? null,
          });
        }
      }

      closeModal();
      render();
    });

    document.body.appendChild(overlay);
    nameInput.focus();
  }

  addBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openResourceModal();
  }, true);

  let currentPage = 1;
  const pageSize = 10;

  function openDeleteResourceModal(resource: Resource) {
    const overlay = createModalOverlay();
    const modal = createModalBox("border-2 border-error/30");
    modal.addEventListener("click", (e) => e.stopPropagation());

    const header = createElement("div", { className: "flex items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-3" });
    const title = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: "Remove resource",
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    header.appendChild(title);
    header.appendChild(closeBtn);

    const body = createElement("div", { className: "mb-1" });
    const message = createElement("p", {
      className: "m-0 text-xs text-slate-500",
      text: `Are you sure you want to remove ${resource.name}? This will not affect existing project team members, but it will no longer appear as a predefined resource.`,
    });

    const actions = createElement("div", {
      className: "flex gap-2 justify-end pt-3 border-t border-slate-100 mt-4",
    });
    const cancelBtn = createElement("button", {
      className: BTN_OUTLINE_SM + " min-h-8",
      text: "Cancel",
    }) as HTMLButtonElement;
    cancelBtn.type = "button";
    const confirmBtn = createElement("button", {
      className: "btn btn-sm rounded-md min-h-8 transition-colors bg-red-600 text-white border-0 hover:bg-red-700 focus:bg-red-700",
      text: "Remove resource",
    }) as HTMLButtonElement;
    confirmBtn.type = "button";

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);

    body.appendChild(message);
    body.appendChild(actions);

    modal.appendChild(header);
    modal.appendChild(body);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });
    cancelBtn.addEventListener("click", () => {
      closeModal();
    });

    confirmBtn.addEventListener("click", async () => {
      if (supabase) {
        const { error } = await supabase.from("resources").delete().eq("id", resource.id);
        if (error) {
          alert(`Error deleting resource: ${error.message}`);
          return;
        }
      }
      resources = resources.filter((r) => r.id !== resource.id);
      closeModal();
      render();
    });
  }

  const controlsRow = createElement("div", {
    className: "mt-1.5 mb-1.5 flex gap-2",
  });
  const searchInput = createElement("input") as HTMLInputElement;
  searchInput.id = "resources-search";
  searchInput.name = "search";
  searchInput.type = "search";
  searchInput.placeholder = "";
  searchInput.className = "input input-bordered input-sm flex-1";
  searchInput.autocomplete = "off";
  controlsRow.appendChild(searchInput);
  section.appendChild(controlsRow);

  const tableWrapper = createElement("div", {
    className: "mt-1.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";

  const resSortKey = resourcesSortKey;
  const resSortDir = resourcesSortDir;
  const thead = document.createElement("thead");
  const headerRowTable = document.createElement("tr");
  const resHeaderCols: { key: typeof resSortKey; label: string; align?: "right" }[] = [
    { key: "name", label: "Name" },
    { key: "mercerRole", label: "Mercer role" },
    { key: "haloEmail", label: "Halo email" },
    { key: "defaultRate", label: "Default rate", align: "right" },
  ];
  resHeaderCols.forEach(({ key, label, align }) => {
    const th = document.createElement("th");
    th.className =
      "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100" +
      (align === "right" ? " text-right" : "") +
      (key === "haloEmail" ? " w-[18rem]" : "") +
      (key === "defaultRate" ? " w-[7rem]" : "");
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5" + (align === "right" ? " justify-end" : "");
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(resSortKey === key, resSortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      resourcesSortKey = key;
      resourcesSortDir = resSortKey === key && resSortDir === "asc" ? "desc" : "asc";
      currentPage = 1;
      renderRows();
    });
    headerRowTable.appendChild(th);
  });
  const actionsHeader = document.createElement("th");
  actionsHeader.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
  actionsHeader.textContent = "Actions";
  headerRowTable.appendChild(actionsHeader);
  thead.appendChild(headerRowTable);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  function renderRows() {
    tbody.innerHTML = "";

    const query = searchInput.value.trim().toLowerCase();

    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      return matchesQuery;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (resourcesSortKey === "name") cmp = (a.name ?? "").localeCompare(b.name ?? "");
      else if (resourcesSortKey === "mercerRole") cmp = (a.mercerRole ?? "").localeCompare(b.mercerRole ?? "");
      else if (resourcesSortKey === "haloEmail") cmp = (a.haloEmail ?? "").localeCompare(b.haloEmail ?? "");
      else cmp = (a.defaultRate ?? 0) - (b.defaultRate ?? 0);
      return resourcesSortDir === "asc" ? cmp : -cmp;
    });

    const total = sorted.length;

    if (currentPage < 1) currentPage = 1;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > maxPage) currentPage = maxPage;

    if (sorted.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No resources match your filters.";
      td.className = "text-xs text-slate-500 py-1.5";
      emptyRow.appendChild(td);
      tbody.appendChild(emptyRow);
      return;
    }

    const startIndex = (currentPage - 1) * pageSize;
    const pageItems = sorted.slice(startIndex, startIndex + pageSize);

    pageItems.forEach((resource) => {
      const row = document.createElement("tr");
      row.className = "border-slate-100";

      const cellClass = "text-xs text-slate-600 py-1.5";

      const nameTd = document.createElement("td");
      nameTd.className = cellClass;
      nameTd.textContent = resource.name;
      row.appendChild(nameTd);

      const roleTd = document.createElement("td");
      roleTd.className = cellClass;
      roleTd.textContent = resource.mercerRole || "—";
      row.appendChild(roleTd);

      const emailTd = document.createElement("td");
      emailTd.className = cellClass + " w-[18rem]";
      emailTd.textContent = resource.haloEmail || "—";
      row.appendChild(emailTd);

      const rateTd = document.createElement("td");
      rateTd.className = cellClass + " text-right pr-4";
      rateTd.textContent = formatCurrency(resource.defaultRate ?? 0);
      row.appendChild(rateTd);

      const actionsTd = document.createElement("td");
      actionsTd.className = "py-1.5 pl-1 text-center whitespace-nowrap";
      const actionsWrap = createElement("div", {
        className: "flex items-center justify-center gap-2",
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      editBtn.setAttribute("aria-label", "Edit resource");
      const editIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      editIcon.setAttribute("viewBox", "0 0 24 24");
      editIcon.setAttribute("class", "w-4 h-4");
      editIcon.setAttribute("fill", "none");
      editIcon.setAttribute("stroke", "currentColor");
      editIcon.setAttribute("stroke-width", "2");
      editIcon.setAttribute("stroke-linecap", "round");
      editIcon.setAttribute("stroke-linejoin", "round");
      editIcon.innerHTML =
        "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z\"/>";
      editBtn.appendChild(editIcon);
      editBtn.addEventListener("click", () => {
        openResourceModal(resource);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      deleteBtn.setAttribute("aria-label", "Remove resource");
      const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      trashSvg.setAttribute("class", "w-4 h-4");
      trashSvg.setAttribute("viewBox", "0 0 24 24");
      trashSvg.setAttribute("fill", "none");
      trashSvg.setAttribute("stroke", "currentColor");
      trashSvg.setAttribute("stroke-width", "2");
      trashSvg.setAttribute("stroke-linecap", "round");
      trashSvg.setAttribute("stroke-linejoin", "round");
      trashSvg.innerHTML =
        "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
      deleteBtn.appendChild(trashSvg);
      deleteBtn.addEventListener("click", () => {
        openDeleteResourceModal(resource);
      });

      actionsWrap.appendChild(editBtn);
      actionsWrap.appendChild(deleteBtn);
      actionsTd.appendChild(actionsWrap);
      row.appendChild(actionsTd);

      tbody.appendChild(row);
    });
  }

  renderRows();

  searchInput.addEventListener("input", () => {
    currentPage = 1;
    renderRows();
  });

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  section.appendChild(tableWrapper);

  const pager = createElement("div", {
    className: "mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 flex-wrap",
  });
  const pagerInfo = createElement("span", {});
  const pagerControls = createElement("div", { className: "flex items-center gap-1" });
  const prevBtn = createElement("button", {
    className:
      "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
    text: "‹",
  }) as HTMLButtonElement;
  prevBtn.type = "button";
  const nextBtn = createElement("button", {
    className:
      "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
    text: "›",
  }) as HTMLButtonElement;
  nextBtn.type = "button";

  pagerControls.appendChild(prevBtn);
  pagerControls.appendChild(nextBtn);
  pager.appendChild(pagerInfo);
  pager.appendChild(pagerControls);
  section.appendChild(pager);

  function updatePager() {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      return matchesQuery;
    });
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / pageSize));
    if (currentPage > maxPage) currentPage = maxPage;
    const start = total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
    const end = Math.min(currentPage * pageSize, total);

    pagerInfo.textContent =
      total === 0
        ? "No resources"
        : `Showing ${start}–${end} of ${total} resources · Page ${currentPage} of ${maxPage}`;

    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= maxPage;
  }

  prevBtn.addEventListener("click", () => {
    if (currentPage <= 1) return;
    currentPage -= 1;
    renderRows();
    updatePager();
  });

  nextBtn.addEventListener("click", () => {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = resources.filter((resource) => {
      const matchesQuery =
        !query ||
        resource.name.toLowerCase().includes(query) ||
        (resource.haloEmail ?? "").toLowerCase().includes(query);
      return matchesQuery;
    });
    const maxPage = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (currentPage >= maxPage) return;
    currentPage += 1;
    renderRows();
    updatePager();
  });

  updatePager();

  return section;
}

function renderPortfoliosSection(): HTMLElement {
  const section = createElement("section");

  const header = createElement("div", {
    className: "flex justify-end mt-[-1.5rem] mb-1",
  });
  const addBtn = createElement("button", {
    className: BTN_PRIMARY_SM,
    text: "Add",
  }) as HTMLButtonElement;
  addBtn.type = "button";
  header.appendChild(addBtn);
  section.appendChild(header);

  const controlsRow = createElement("div", {
    className: "mt-1.5 mb-1.5 flex gap-2",
  });
  const searchInput = createElement("input") as HTMLInputElement;
  searchInput.id = "portfolios-search";
  searchInput.name = "search";
  searchInput.type = "search";
  searchInput.placeholder = "";
  searchInput.className = "input input-bordered input-sm flex-1";
  searchInput.autocomplete = "off";
  controlsRow.appendChild(searchInput);
  section.appendChild(controlsRow);

  function openPortfolioModal(existing?: Portfolio) {
    const overlay = createModalOverlay();
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());

    const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
    const modalTitle = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: existing ? "Edit portfolio" : "Add portfolio",
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);
    const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
    modal.appendChild(separator);
    const modalBody = createElement("div", { className: "mt-2" });

    const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;
    const rowClass = "flex items-center gap-3 w-full";
    const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-28";
    const inputClass =
      "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";

    const nameGroup = createElement("div", { className: rowClass });
    const nameLabel = createElement("label", { className: labelClass, text: "Portfolio name" }) as HTMLLabelElement;
    nameLabel.htmlFor = "modal-portfolio-name";
    const nameInput = createElement("input") as HTMLInputElement;
    nameInput.id = "modal-portfolio-name";
    nameInput.name = "name";
    nameInput.autocomplete = "off";
    nameInput.className = inputClass;
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.placeholder = "";
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    const clientGroup = createElement("div", { className: rowClass });
    const clientLabel = createElement("label", { className: labelClass, text: "Customer" }) as HTMLLabelElement;
    clientLabel.htmlFor = "modal-portfolio-client";
    const clientInput = createElement("input") as HTMLInputElement;
    clientInput.id = "modal-portfolio-client";
    clientInput.name = "client";
    clientInput.autocomplete = "off";
    clientInput.className = inputClass;
    clientInput.type = "text";
    clientInput.required = true;
    clientInput.placeholder = "";
    clientGroup.appendChild(clientLabel);
    clientGroup.appendChild(clientInput);

    const clientManagerGroup = createElement("div", { className: rowClass });
    const clientManagerLabel = createElement("label", { className: labelClass, text: "Client Manager" }) as HTMLLabelElement;
    clientManagerLabel.htmlFor = "modal-portfolio-client-manager";
    const clientManagerInput = createElement("input") as HTMLInputElement;
    clientManagerInput.id = "modal-portfolio-client-manager";
    clientManagerInput.name = "clientManager";
    clientManagerInput.autocomplete = "off";
    clientManagerInput.className = inputClass;
    clientManagerInput.type = "text";
    clientManagerInput.required = true;
    clientManagerInput.placeholder = "";
    clientManagerGroup.appendChild(clientManagerLabel);
    clientManagerGroup.appendChild(clientManagerInput);

    const technicalClientManagerGroup = createElement("div", { className: rowClass });
    const technicalClientManagerLabel = createElement("label", { className: labelClass, text: "Technical Client Manager" }) as HTMLLabelElement;
    technicalClientManagerLabel.htmlFor = "modal-portfolio-technical-client-manager";
    const technicalClientManagerInput = createElement("input") as HTMLInputElement;
    technicalClientManagerInput.id = "modal-portfolio-technical-client-manager";
    technicalClientManagerInput.name = "technicalClientManager";
    technicalClientManagerInput.autocomplete = "off";
    technicalClientManagerInput.className = inputClass;
    technicalClientManagerInput.type = "text";
    technicalClientManagerInput.required = true;
    technicalClientManagerInput.placeholder = "";
    technicalClientManagerGroup.appendChild(technicalClientManagerLabel);
    technicalClientManagerGroup.appendChild(technicalClientManagerInput);

    const actions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
    const resetBtn = createElement("button", {
      className: BTN_GHOST_SM,
      text: "Clear",
    }) as HTMLButtonElement;
    resetBtn.type = "button";
    const submitBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: existing ? "Save changes" : "Save portfolio",
    }) as HTMLButtonElement;
    submitBtn.type = "submit";
    actions.appendChild(submitBtn);
    actions.appendChild(resetBtn);

    form.appendChild(nameGroup);
    form.appendChild(clientGroup);
    form.appendChild(clientManagerGroup);
    form.appendChild(technicalClientManagerGroup);
    form.appendChild(actions);

    if (existing) {
      nameInput.value = existing.name;
      clientInput.value = existing.client;
      clientManagerInput.value = existing.clientManager ?? "";
      technicalClientManagerInput.value = existing.technicalClientManager ?? "";
    }

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });

    resetBtn.addEventListener("click", () => {
      nameInput.value = "";
      clientInput.value = "";
      clientManagerInput.value = "";
      technicalClientManagerInput.value = "";
      nameInput.focus();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = nameInput.value.trim();
      const client = clientInput.value.trim();
      const clientManager = clientManagerInput.value.trim() || null;
      const technicalClientManager = technicalClientManagerInput.value.trim() || null;

      if (!name || !client) {
        alert("Please enter portfolio name and customer.");
        return;
      }
      if (!clientManager || !technicalClientManager) {
        alert("Please enter Client Manager and Technical Client Manager.");
        return;
      }

      if (existing) {
        if (!supabase) {
          portfolios = portfolios.map((p) =>
            p.id === existing.id ? { ...p, name, client, clientManager, technicalClientManager } : p,
          );
        } else {
          const { error } = await supabase
            .from("portfolios")
            .update({ name, client, client_manager: clientManager, technical_client_manager: technicalClientManager })
            .eq("id", existing.id);
          if (error) {
            alert(`Error updating portfolio: ${error.message}`);
            return;
          }

          portfolios = portfolios.map((p) =>
            p.id === existing.id ? { ...p, name, client, clientManager, technicalClientManager } : p,
          );
        }
      } else {
        if (!supabase) {
          const newPortfolio: Portfolio = {
            id: portfolioIdCounter++,
            name,
            client,
            clientManager,
            technicalClientManager,
          };
          portfolios.push(newPortfolio);
          if (selectedPortfolioId == null) {
            selectedPortfolioId = newPortfolio.id;
          }
        } else {
          const { data, error } = await supabase
            .from("portfolios")
            .insert({ name, client, client_manager: clientManager, technical_client_manager: technicalClientManager })
            .select("id, name, client, client_manager, technical_client_manager")
            .single();
          if (error || !data) {
            alert(`Error creating portfolio: ${error?.message ?? "Unknown error"}`);
            return;
          }
          const newPortfolio: Portfolio = {
            id: data.id,
            name: data.name,
            client: data.client,
            clientManager: (data as { client_manager?: string | null }).client_manager ?? null,
            technicalClientManager: (data as { technical_client_manager?: string | null }).technical_client_manager ?? null,
          };
          portfolios.push(newPortfolio);
          if (selectedPortfolioId == null) {
            selectedPortfolioId = newPortfolio.id;
          }
        }
      }

      closeModal();
      render();
    });

    modalBody.appendChild(form);
    modal.appendChild(modalBody);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    nameInput.focus();
  }

  addBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openPortfolioModal();
  }, true);

  const tableWrapper = createElement("div", {
    className: "mt-1.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";

  let portfoliosSortKey: "name" | "client" | "clientManager" | "technicalClientManager" = "name";
  let portfoliosSortDir: "asc" | "desc" = "asc";
  let portfoliosPage = 0;
  const PORTFOLIOS_PAGE_SIZE = 10;

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ([
    { key: "name" as const, label: "Name" },
    { key: "client" as const, label: "Client" },
    { key: "clientManager" as const, label: "Client Manager" },
    { key: "technicalClientManager" as const, label: "Technical Client Manager" },
  ]).forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className =
      "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5";
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(portfoliosSortKey === key, portfoliosSortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      portfoliosSortKey = key;
      portfoliosSortDir = portfoliosSortKey === key && portfoliosSortDir === "asc" ? "desc" : "asc";
      portfoliosPage = 0;
      renderPortfolioRows();
      renderPortfolioPager();
    });
    headerRow.appendChild(th);
  });
  const actionsTh = document.createElement("th");
  actionsTh.className = "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
  actionsTh.textContent = "Actions";
  headerRow.appendChild(actionsTh);
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  function renderPortfolioRows() {
    tbody.innerHTML = "";

    const query = searchInput.value.trim().toLowerCase();
    const filtered = portfolios.filter((portfolio) => {
      if (!query) return true;
      return (
        portfolio.name.toLowerCase().includes(query) ||
        portfolio.client.toLowerCase().includes(query)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (portfoliosSortKey === "name") cmp = a.name.localeCompare(b.name);
      else if (portfoliosSortKey === "client") cmp = a.client.localeCompare(b.client);
      else if (portfoliosSortKey === "clientManager") cmp = (a.clientManager ?? "").localeCompare(b.clientManager ?? "");
      else cmp = (a.technicalClientManager ?? "").localeCompare(b.technicalClientManager ?? "");
      return portfoliosSortDir === "asc" ? cmp : -cmp;
    });

    const total = sorted.length;
    const maxPage = Math.max(1, Math.ceil(total / PORTFOLIOS_PAGE_SIZE));
    if (portfoliosPage >= maxPage) portfoliosPage = Math.max(0, maxPage - 1);

    if (total === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No portfolios match your search.";
      td.className = "text-xs text-slate-500 py-1.5";
      emptyRow.appendChild(td);
      tbody.appendChild(emptyRow);
      return;
    }

    const startIndex = portfoliosPage * PORTFOLIOS_PAGE_SIZE;
    const pageItems = sorted.slice(startIndex, startIndex + PORTFOLIOS_PAGE_SIZE);

    pageItems.forEach((portfolio) => {
      const row = document.createElement("tr");
      row.className = "border-slate-100";

      const cellClass = "text-xs text-slate-600 py-1.5";

      const nameTd = document.createElement("td");
      nameTd.className = cellClass;
      nameTd.textContent = portfolio.name;
      row.appendChild(nameTd);

      const clientTd = document.createElement("td");
      clientTd.className = cellClass;
      clientTd.textContent = portfolio.client;
      row.appendChild(clientTd);

      const clientManagerTd = document.createElement("td");
      clientManagerTd.className = cellClass;
      clientManagerTd.textContent = portfolio.clientManager ?? "—";
      row.appendChild(clientManagerTd);

      const technicalClientManagerTd = document.createElement("td");
      technicalClientManagerTd.className = cellClass;
      technicalClientManagerTd.textContent = portfolio.technicalClientManager ?? "—";
      row.appendChild(technicalClientManagerTd);

      const actionsTd = document.createElement("td");
      actionsTd.className = "py-1.5 text-center whitespace-nowrap";

      const actionsWrap = createElement("div", {
        className: "flex items-center justify-center gap-2",
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      editBtn.setAttribute("aria-label", "Edit");
      const editSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      editSvg.setAttribute("class", "w-4 h-4");
      editSvg.setAttribute("viewBox", "0 0 24 24");
      editSvg.setAttribute("fill", "none");
      editSvg.setAttribute("stroke", "currentColor");
      editSvg.setAttribute("stroke-width", "2");
      editSvg.setAttribute("stroke-linecap", "round");
      editSvg.setAttribute("stroke-linejoin", "round");
      editSvg.innerHTML = "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z\"/>";
      editBtn.appendChild(editSvg);
      editBtn.addEventListener("click", () => {
        openPortfolioModal(portfolio);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      deleteBtn.setAttribute("aria-label", "Delete");
      const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      trashSvg.setAttribute("class", "w-4 h-4");
      trashSvg.setAttribute("viewBox", "0 0 24 24");
      trashSvg.setAttribute("fill", "none");
      trashSvg.setAttribute("stroke", "currentColor");
      trashSvg.setAttribute("stroke-width", "2");
      trashSvg.setAttribute("stroke-linecap", "round");
      trashSvg.setAttribute("stroke-linejoin", "round");
      trashSvg.innerHTML =
        "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
      deleteBtn.appendChild(trashSvg);
      deleteBtn.addEventListener("click", async () => {
        const relatedProjects = projects.filter((project) => project.portfolioId === portfolio.id);
        const message =
          relatedProjects.length > 0
            ? `This portfolio has ${relatedProjects.length} project(s) linked. Deleting it will also remove those projects. Continue?`
            : "Are you sure you want to delete this portfolio?";
        const confirmed = await openConfirmModal({
          title: "Delete portfolio?",
          message,
          confirmLabel: "Delete",
          danger: true,
        });
        if (!confirmed) return;

        if (supabase) {
          const { error } = await supabase.from("portfolios").delete().eq("id", portfolio.id);
          if (error) {
            alert(`Error deleting portfolio: ${error.message}`);
            return;
          }
        }

        portfolios = portfolios.filter((p) => p.id !== portfolio.id);
        projects = projects.filter((project) => project.portfolioId !== portfolio.id);

        if (selectedPortfolioId === portfolio.id) {
          selectedPortfolioId = portfolios.length > 0 ? portfolios[0].id : null;
        }

        render();
      });

      actionsWrap.appendChild(editBtn);
      actionsWrap.appendChild(deleteBtn);
      actionsTd.appendChild(actionsWrap);
      row.appendChild(actionsTd);

      tbody.appendChild(row);
    });
  }

  renderPortfolioRows();

  searchInput.addEventListener("input", () => {
    portfoliosPage = 0;
    renderPortfolioRows();
    renderPortfolioPager();
  });

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  section.appendChild(tableWrapper);

  const pagerRow = createElement("div", {
    className: "flex items-center justify-between gap-2 mt-2 text-xs text-slate-500 flex-wrap",
  });

  function renderPortfolioPager() {
    pagerRow.innerHTML = "";

    const query = searchInput.value.trim().toLowerCase();
    const filtered = portfolios.filter((portfolio) => {
      if (!query) return true;
      return (
        portfolio.name.toLowerCase().includes(query) ||
        portfolio.client.toLowerCase().includes(query)
      );
    });

    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / PORTFOLIOS_PAGE_SIZE));
    if (portfoliosPage >= maxPage) portfoliosPage = Math.max(0, maxPage - 1);

    const start = total === 0 ? 0 : portfoliosPage * PORTFOLIOS_PAGE_SIZE + 1;
    const end = total === 0 ? 0 : Math.min((portfoliosPage + 1) * PORTFOLIOS_PAGE_SIZE, total);

    const info = createElement("span", {
      className: "text-xs text-slate-500",
      text: total === 0 ? "No portfolios" : `Showing ${start}-${end} of ${total}`,
    });

    const btns = createElement("div", { className: "flex items-center gap-1" });
    const prevBtn = createElement("button", {
      className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
      text: "‹",
    }) as HTMLButtonElement;
    const nextBtn = createElement("button", {
      className: "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500",
      text: "›",
    }) as HTMLButtonElement;

    prevBtn.disabled = portfoliosPage <= 0;
    nextBtn.disabled = portfoliosPage >= maxPage - 1 || maxPage <= 1;

    prevBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (portfoliosPage <= 0) return;
      portfoliosPage -= 1;
      renderPortfolioRows();
      renderPortfolioPager();
    });

    nextBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (portfoliosPage >= maxPage - 1) return;
      portfoliosPage += 1;
      renderPortfolioRows();
      renderPortfolioPager();
    });

    btns.appendChild(prevBtn);
    btns.appendChild(nextBtn);

    pagerRow.appendChild(info);
    pagerRow.appendChild(btns);
  }

  renderPortfolioRows();
  renderPortfolioPager();
  section.appendChild(pagerRow);

  return section;
}

function renderProjectsSection(): HTMLElement {
  const section = createElement("section");

  const actionsRow = createElement("div", { className: "flex justify-end mt-[-1.5rem] mb-1" });
  const headerAddBtn = createElement("button", {
    className: BTN_PRIMARY_SM,
    text: "Add",
  }) as HTMLButtonElement;
  headerAddBtn.type = "button";
  actionsRow.appendChild(headerAddBtn);
  section.appendChild(actionsRow);

  function openProjectModal(existing?: Project) {
    const overlay = createModalOverlay();
    const modal = createModalBox("border-0");
    modal.addEventListener("click", (e) => e.stopPropagation());

    const modalHeader = createElement("div", { className: "flex items-center justify-between gap-3 pb-3 mb-0" });
    const modalTitle = createElement("h3", {
      className: "m-0 text-[0.85rem] font-semibold text-slate-800",
      text: existing ? "Edit project" : "Add project",
    });
    const closeBtn = createElement("button", {
      className: BTN_MODAL_CLOSE,
      text: "×",
    }) as HTMLButtonElement;
    closeBtn.type = "button";
    modalHeader.appendChild(modalTitle);
    modalHeader.appendChild(closeBtn);
    modal.appendChild(modalHeader);
    const separator = createElement("div", { className: "border-b border-slate-100 mb-3" });
    modal.appendChild(separator);
    const modalBody = createElement("div", { className: "mt-2" });

    const form = createElement("form", { className: "flex flex-col gap-3" }) as HTMLFormElement;
    const rowClass = "flex items-center gap-3 w-full";
    const labelClass = "text-xs text-slate-500 font-normal shrink-0 w-28";
    const inputClass =
      "input input-bordered input-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400/30";
    const selectClass =
      "select select-bordered select-sm flex-1 min-w-0 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-800 min-h-8 focus:bg-white focus:border-indigo-400";

    const nameGroup = createElement("div", { className: rowClass });
    const nameLabel = createElement("label", { className: labelClass, text: "Project name" }) as HTMLLabelElement;
    nameLabel.htmlFor = "modal-project-name";
    const nameInput = createElement("input") as HTMLInputElement;
    nameInput.id = "modal-project-name";
    nameInput.name = "name";
    nameInput.autocomplete = "off";
    nameInput.className = inputClass;
    nameInput.type = "text";
    nameInput.required = true;
    nameInput.placeholder = "";
    nameGroup.appendChild(nameLabel);
    nameGroup.appendChild(nameInput);

    const portfolioGroup = createElement("div", { className: rowClass });
    const portfolioLabelModal = createElement("label", { className: labelClass, text: "Portfolio" }) as HTMLLabelElement;
    portfolioLabelModal.htmlFor = "modal-project-portfolio";
    const portfolioSelectModal = createElement("select") as HTMLSelectElement;
    portfolioSelectModal.id = "modal-project-portfolio";
    portfolioSelectModal.name = "portfolioId";
    portfolioSelectModal.className = selectClass;
    const emptyOptModal = createElement("option", { text: "Select a portfolio" }) as HTMLOptionElement;
    emptyOptModal.value = "";
    portfolioSelectModal.appendChild(emptyOptModal);
    portfolios.forEach((p) => {
      const opt = createElement("option", {
        text: `${p.name} - ${p.client}`,
      }) as HTMLOptionElement;
      opt.value = String(p.id);
      portfolioSelectModal.appendChild(opt);
    });
    portfolioSelectModal.value = existing ? String(existing.portfolioId) : "";
    portfolioGroup.appendChild(portfolioLabelModal);
    portfolioGroup.appendChild(portfolioSelectModal);

    const typeGroup = createElement("div", { className: rowClass });
    const typeLabel = createElement("label", { className: labelClass, text: "Project type" }) as HTMLLabelElement;
    typeLabel.htmlFor = "modal-project-type";
    const typeSelect = createElement("select") as HTMLSelectElement;
    typeSelect.id = "modal-project-type";
    typeSelect.name = "projectType";
    typeSelect.className = selectClass;
    const types: ProjectType[] = [
      "Staff Augmentation",
      "Time & Materials",
      "Fixed Time and Fixed Price",
    ];
    const emptyOption = createElement("option", { text: "Select a type" }) as HTMLOptionElement;
    emptyOption.value = "";
    typeSelect.appendChild(emptyOption);
    types.forEach((t) => {
      const option = createElement("option", { text: t }) as HTMLOptionElement;
      option.value = t;
      typeSelect.appendChild(option);
    });
    typeGroup.appendChild(typeLabel);
    typeGroup.appendChild(typeSelect);

    const actions = createElement("div", { className: "flex gap-2 justify-end pt-2 border-t border-slate-100" });
    const resetBtn = createElement("button", {
      className: BTN_GHOST_SM,
      text: "Clear",
    }) as HTMLButtonElement;
    resetBtn.type = "button";
    const submitBtn = createElement("button", {
      className: BTN_PRIMARY_SM,
      text: existing ? "Save changes" : "Save project",
    }) as HTMLButtonElement;
    submitBtn.type = "submit";
    actions.appendChild(submitBtn);
    actions.appendChild(resetBtn);

    form.appendChild(nameGroup);
    form.appendChild(portfolioGroup);
    form.appendChild(typeGroup);
    form.appendChild(actions);

    if (existing) {
      nameInput.value = existing.name;
      typeSelect.value = existing.type;
    }

    function closeModal() {
      overlay.remove();
    }

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });
    closeBtn.addEventListener("click", () => {
      closeModal();
    });

    resetBtn.addEventListener("click", () => {
      nameInput.value = "";
      typeSelect.value = "";
      nameInput.focus();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const name = nameInput.value.trim();
      const type = typeSelect.value as ProjectType | "";
      const portfolioValue = portfolioSelectModal.value;

      if (!name || !type || !portfolioValue) {
        alert("Please enter project name, portfolio and type.");
        return;
      }

      const portfolioId = Number(portfolioValue);

      if (existing) {
        if (!supabase) {
          projects = projects.map((project) =>
            project.id === existing.id ? { ...project, name, type, portfolioId } : project,
          );
        } else {
          const { error } = await supabase
            .from("projects")
            .update({ name, type, portfolio_id: portfolioId })
            .eq("id", existing.id);
          if (error) {
            alert(`Error updating project: ${error.message}`);
            return;
          }

          projects = projects.map((project) =>
            project.id === existing.id ? { ...project, name, type, portfolioId } : project,
          );
        }
      } else {
        if (!supabase) {
          projects.push({
            id: projectIdCounter++,
            name,
            type,
            portfolioId,
            description: null,
            sowEndDate: null,
            funding: null,
            sowLink: null,
            hubspotDeal: null,
            netsuiteProjectCode: null,
            currentSowAmount: null,
            techStack: null,
            methodology: null,
            scopeTimeline: null,
            risks: null,
            capacityVsPlan: null,
            overallStatusDescription: null,
            deliveryHighlights: null,
            pathToGreen: null,
            risksSummary: null,
          });
        } else {
          const { data, error } = await supabase
            .from("projects")
            .insert({ name, type, portfolio_id: portfolioId })
            .select("id, name, type, portfolio_id, sow_end_date, funding, sow_link, hubspot_deal, netsuite_project_code, current_sow_amount")
            .single();
          if (error || !data) {
            alert(`Error creating project: ${error?.message ?? "Unknown error"}`);
            return;
          }
          const row = data as {
            id: number;
            name: string;
            type: ProjectType;
            portfolio_id: number;
            sow_end_date?: string | null;
            funding?: string | null;
            sow_link?: string | null;
            hubspot_deal?: string | null;
            netsuite_project_code?: string | null;
            current_sow_amount?: number | null;
          };
          const fundingVal = row.funding === "CAPEX" || row.funding === "OPEX" || row.funding === "CAPEX - OPEX" ? row.funding : null;
          projects.push({
            id: row.id,
            name: row.name,
            type: row.type,
            portfolioId: row.portfolio_id,
            sowEndDate: (row.sow_end_date ?? null) as string | null,
            funding: fundingVal as FundingType | null,
            sowLink: row.sow_link ?? null,
            hubspotDeal: row.hubspot_deal ?? null,
            netsuiteProjectCode: row.netsuite_project_code ?? null,
            currentSowAmount: row.current_sow_amount != null ? Number(row.current_sow_amount) : null,
            techStack: null,
            methodology: null,
            scopeTimeline: null,
            risks: null,
            capacityVsPlan: null,
            overallStatusDescription: null,
            deliveryHighlights: null,
            pathToGreen: null,
            risksSummary: null,
          });
        }
      }

      closeModal();
      render();
    });

    modalBody.appendChild(form);
    modal.appendChild(modalBody);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    nameInput.focus();
  }

  const controlsRow = createElement("div", {
    className: "mt-1.5 mb-1.5 flex gap-2",
  });
  const searchInput = createElement("input") as HTMLInputElement;
  searchInput.id = "projects-search";
  searchInput.name = "search";
  searchInput.type = "search";
  searchInput.placeholder = "";
  searchInput.className = "input input-bordered input-sm flex-1";
  searchInput.autocomplete = "off";
  controlsRow.appendChild(searchInput);
  section.appendChild(controlsRow);

  headerAddBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openProjectModal();
  }, true);

  let projectsPage = 0;
  const PROJECTS_PAGE_SIZE_LOCAL = PROJECTS_PAGE_SIZE;
  let projectsSortKey: "name" | "portfolio" | "type" = "name";
  let projectsSortDir: "asc" | "desc" = "asc";

  const tableWrapper = createElement("div", {
    className: "mt-1.5 overflow-x-auto rounded-box border border-slate-200 bg-white",
  });
  const table = document.createElement("table");
  table.className = "table table-xs table-zebra";

  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  const sortableCols: { key: "name" | "portfolio" | "type"; label: string }[] = [
    { key: "name", label: "Name" },
    { key: "portfolio", label: "Portfolio" },
    { key: "type", label: "Type" },
  ];
  sortableCols.forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className =
      "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs cursor-pointer select-none hover:bg-slate-100";
    const wrap = document.createElement("span");
    wrap.className = "inline-flex items-center gap-1.5";
    wrap.textContent = label;
    const iconWrap = document.createElement("span");
    iconWrap.className = "inline-flex flex-col justify-center";
    iconWrap.appendChild(makeTableSortIcon(projectsSortKey === key, projectsSortDir));
    wrap.appendChild(iconWrap);
    th.appendChild(wrap);
    th.addEventListener("click", () => {
      projectsSortKey = key;
      projectsSortDir =
        projectsSortKey === key && projectsSortDir === "asc" ? "desc" : "asc";
      projectsPage = 0;
      renderProjectRows();
    });
    headerRow.appendChild(th);
  });
  const actionsTh = document.createElement("th");
  actionsTh.className =
    "bg-slate-50 text-slate-500 font-normal border-slate-200 py-2 text-xs text-center w-px whitespace-nowrap";
  actionsTh.textContent = "Actions";
  headerRow.appendChild(actionsTh);
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  function renderProjectRows() {
    tbody.innerHTML = "";

    const query = searchInput.value.trim().toLowerCase();
    const filtered = projects.filter((project) => {
      if (!query) return true;
      const portfolio = portfolios.find((p) => p.id === project.portfolioId);
      const portfolioLabel = portfolio ? `${portfolio.name} - ${portfolio.client}` : "";
      return (
        project.name.toLowerCase().includes(query) ||
        portfolioLabel.toLowerCase().includes(query)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      const getVal = (p: Project) => {
        if (projectsSortKey === "name") return p.name.toLowerCase();
        if (projectsSortKey === "type") return p.type.toLowerCase();
        const port = portfolios.find((x) => x.id === p.portfolioId);
        return (port ? `${port.name} - ${port.client}` : "").toLowerCase();
      };
      const va = getVal(a);
      const vb = getVal(b);
      if (va < vb) return projectsSortDir === "asc" ? -1 : 1;
      if (va > vb) return projectsSortDir === "asc" ? 1 : -1;
      return 0;
    });

    const total = sorted.length;
    const maxPage = Math.max(1, Math.ceil(total / PROJECTS_PAGE_SIZE_LOCAL));
    if (projectsPage >= maxPage) projectsPage = Math.max(0, maxPage - 1);
    const startIndex = projectsPage * PROJECTS_PAGE_SIZE_LOCAL;
    const pageItems = sorted.slice(startIndex, startIndex + PROJECTS_PAGE_SIZE_LOCAL);

    if (pageItems.length === 0) {
      const emptyRow = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 4;
      td.textContent = "No projects match your search.";
      td.className = "text-xs text-slate-500 py-1.5";
      emptyRow.appendChild(td);
      tbody.appendChild(emptyRow);
      return;
    }

    pageItems.forEach((project) => {
      const row = document.createElement("tr");
      row.className = "border-slate-100";

      const cellClass = "text-xs text-slate-600 py-1.5";

      const nameTd = document.createElement("td");
      nameTd.className = cellClass;
      nameTd.textContent = project.name;
      row.appendChild(nameTd);

      const portfolioTd = document.createElement("td");
      portfolioTd.className = cellClass;
      const portfolio = portfolios.find((p) => p.id === project.portfolioId);
      portfolioTd.textContent = portfolio ? `${portfolio.name} - ${portfolio.client}` : "—";
      row.appendChild(portfolioTd);

      const typeTd = document.createElement("td");
      typeTd.className = cellClass;
      typeTd.textContent = project.type;
      row.appendChild(typeTd);

      const actionsTd = document.createElement("td");
      actionsTd.className = "py-1.5 text-center whitespace-nowrap";

      const actionsWrap = createElement("div", {
        className: "flex items-center justify-center gap-2",
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      editBtn.setAttribute("aria-label", "Edit project");
      const editSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      editSvg.setAttribute("class", "w-4 h-4");
      editSvg.setAttribute("viewBox", "0 0 24 24");
      editSvg.setAttribute("fill", "none");
      editSvg.setAttribute("stroke", "currentColor");
      editSvg.setAttribute("stroke-width", "2");
      editSvg.setAttribute("stroke-linecap", "round");
      editSvg.setAttribute("stroke-linejoin", "round");
      editSvg.innerHTML =
        "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z\"/>";
      editBtn.appendChild(editSvg);
      editBtn.addEventListener("click", () => {
        openProjectModal(project);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className =
        "btn btn-ghost btn-xs btn-square min-h-0 h-7 w-7 p-0 text-slate-500 hover:text-slate-700 hover:bg-slate-100 border-0";
      deleteBtn.setAttribute("aria-label", "Delete");
      const trashSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      trashSvg.setAttribute("class", "w-4 h-4");
      trashSvg.setAttribute("viewBox", "0 0 24 24");
      trashSvg.setAttribute("fill", "none");
      trashSvg.setAttribute("stroke", "currentColor");
      trashSvg.setAttribute("stroke-width", "2");
      trashSvg.setAttribute("stroke-linecap", "round");
      trashSvg.setAttribute("stroke-linejoin", "round");
      trashSvg.innerHTML =
        "<polyline points=\"3 6 5 6 21 6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/><line x1=\"10\" y1=\"11\" x2=\"10\" y2=\"17\"/><line x1=\"14\" y1=\"11\" x2=\"14\" y2=\"17\"/>";
      deleteBtn.appendChild(trashSvg);
      deleteBtn.addEventListener("click", async () => {
        const confirmed = await openConfirmModal({
          title: "Delete project?",
          message: "Are you sure you want to delete this project? This cannot be undone.",
          confirmLabel: "Delete",
          danger: true,
        });
        if (!confirmed) return;
        if (supabase) {
          const { error } = await supabase.from("projects").delete().eq("id", project.id);
          if (error) {
            alert(`Error deleting project: ${error.message}`);
            return;
          }
        }
        projects = projects.filter((p) => p.id !== project.id);
        render();
      });

      actionsWrap.appendChild(editBtn);
      actionsWrap.appendChild(deleteBtn);
      actionsTd.appendChild(actionsWrap);
      row.appendChild(actionsTd);

      tbody.appendChild(row);
    });
  }

  renderProjectRows();

  searchInput.addEventListener("input", () => {
    renderProjectRows();
  });

  table.appendChild(tbody);
  tableWrapper.appendChild(table);
  section.appendChild(tableWrapper);

  const pager = createElement("div", {
    className: "flex items-center justify-between gap-2 mt-2 text-xs text-slate-500 flex-wrap",
  });
  const pagerInfo = createElement("span", { text: "" });
  const pagerBtns = createElement("div", { className: "flex items-center gap-1" });
  const prevBtn = createElement("button", {
    type: "button",
    className:
      "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
    text: "‹",
  }) as HTMLButtonElement;
  const nextBtn = createElement("button", {
    type: "button",
    className:
      "btn btn-ghost btn-sm btn-square rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300 disabled:opacity-40 transition-colors",
    text: "›",
  }) as HTMLButtonElement;

  function updatePager() {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = projects.filter((project) => {
      if (!query) return true;
      const portfolio = portfolios.find((p) => p.id === project.portfolioId);
      const portfolioLabel = portfolio ? `${portfolio.name} - ${portfolio.client}` : "";
      return (
        project.name.toLowerCase().includes(query) ||
        portfolioLabel.toLowerCase().includes(query)
      );
    });
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / PROJECTS_PAGE_SIZE_LOCAL));
    if (projectsPage >= maxPage) projectsPage = Math.max(0, maxPage - 1);
    const start = total === 0 ? 0 : projectsPage * PROJECTS_PAGE_SIZE_LOCAL + 1;
    const end =
      total === 0 ? 0 : Math.min((projectsPage + 1) * PROJECTS_PAGE_SIZE_LOCAL, total);
    pagerInfo.textContent =
      total === 0 ? "Showing 0 of 0" : `Showing ${start}-${end} of ${total}`;
    prevBtn.disabled = projectsPage <= 0;
    nextBtn.disabled = projectsPage >= maxPage - 1 || maxPage <= 1;
  }

  prevBtn.addEventListener("click", () => {
    if (projectsPage <= 0) return;
    projectsPage -= 1;
    renderProjectRows();
    updatePager();
  });
  nextBtn.addEventListener("click", () => {
    const query = searchInput.value.trim().toLowerCase();
    const filtered = projects.filter((project) => {
      if (!query) return true;
      const portfolio = portfolios.find((p) => p.id === project.portfolioId);
      const portfolioLabel = portfolio ? `${portfolio.name} - ${portfolio.client}` : "";
      return (
        project.name.toLowerCase().includes(query) ||
        portfolioLabel.toLowerCase().includes(query)
      );
    });
    const total = filtered.length;
    const maxPage = Math.max(1, Math.ceil(total / PROJECTS_PAGE_SIZE_LOCAL));
    if (projectsPage >= maxPage - 1) return;
    projectsPage += 1;
    renderProjectRows();
    updatePager();
  });

  pagerBtns.appendChild(prevBtn);
  pagerBtns.appendChild(nextBtn);
  pager.appendChild(pagerInfo);
  pager.appendChild(pagerBtns);
  section.appendChild(pager);
  updatePager();

  return section;
}

render();
