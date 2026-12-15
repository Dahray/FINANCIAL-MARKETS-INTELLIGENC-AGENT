/**
 * Institutional API Client & Authenticated Fetch Wrapper for FMIP Next.js Dashboard.
 */

import type {
  AssistantAskResponse,
  CompetitorEvent,
  CompetitorProfile,
  OpportunityRadarItem,
  RegulatoryEvent,
  SourceRegisterEntry,
  WeeklyReportSummary,
} from "@/types/intelligence";

export const API_BASE_URL =
  typeof window !== "undefined"
    ? "/api/v1"
    : process.env.INTERNAL_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      "http://127.0.0.1:8000/api/v1";

const TOKEN_STORAGE_KEY = "fmip_access_token";
const USER_STORAGE_KEY = "fmip_current_user";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: AuthUser): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const isGet = !options.method || options.method.toUpperCase() === "GET";
  const maxAttempts = isGet ? 3 : 1;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
      });

      if (!response.ok) {
        const errorText = await response.text();
        if (isGet && [502, 503, 504].includes(response.status) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 900 * attempt));
          continue;
        }
        throw new Error(`API Error (${response.status}): ${errorText}`);
      }
      return (await response.json()) as T;
    } catch (err) {
      lastError = err;
      if (isGet && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError;
}

let overviewInFlight: Promise<any> | null = null;

export const fmipApi = {
  login: async (email: string, password: string) => {
    const res = await apiFetch<{
      access_token: string;
      refresh_token: string;
      user: AuthUser;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthSession(res.access_token, res.user);
    return res;
  },

  getOverviewDashboard: (refresh = false) => {
    if (!refresh && overviewInFlight) {
      return overviewInFlight;
    }
    const p = apiFetch<any>(`/overview/dashboard${refresh ? "?refresh=true" : ""}`).finally(
      () => {
        if (overviewInFlight === p) overviewInFlight = null;
      }
    );
    if (!refresh) {
      overviewInFlight = p;
    }
    return p;
  },

  getMarketTimeseries: (symbol: string, limit = 60) =>
    apiFetch<any[]>(
      `/markets/timeseries?symbol=${encodeURIComponent(symbol)}&limit=${limit}`
    ),

  getSymbolAnalytics: (symbol: string) =>
    apiFetch<any>(`/markets/analytics/${encodeURIComponent(symbol)}`),

  getYieldCurve: (curveName = "NGN_SOVEREIGN_FMDQ") =>
    apiFetch<any>(`/markets/yield-curve?curve_name=${encodeURIComponent(curveName)}`),

  triggerIngestion: () =>
    apiFetch<any>("/markets/ingest", { method: "POST" }),

  getMacroIndicators: (country?: string) =>
    apiFetch<any[]>(
      `/macro/indicators${country ? `?country=${encodeURIComponent(country)}` : ""}`
    ),

  getForecast: (targetCode: string, horizonSteps = 4) =>
    apiFetch<any>(
      `/macro/forecasts/${encodeURIComponent(targetCode)}?horizon_steps=${horizonSteps}`
    ),

  getEconometrics: () => apiFetch<any>("/macro/econometrics"),

  getScenarios: (portfolioValueNgn = 10_000_000_000) =>
    apiFetch<any>(`/macro/scenarios?portfolio_value_ngn=${portfolioValueNgn}`),

  getOpportunities: (opportunityClass?: string) =>
    apiFetch<OpportunityRadarItem[]>(
      `/opportunities${
        opportunityClass ? `?opportunity_class=${encodeURIComponent(opportunityClass)}` : ""
      }`
    ),

  getCompetitorProfiles: (category?: string) =>
    apiFetch<CompetitorProfile[]>(
      `/competitors/profiles${
        category ? `?category=${encodeURIComponent(category)}` : ""
      }`
    ),

  getCompetitorEvents: () => apiFetch<CompetitorEvent[]>("/competitors/events"),

  getRegulatoryEvents: (regulatorCode?: string) =>
    apiFetch<RegulatoryEvent[]>(
      `/regulatory/events${
        regulatorCode ? `?regulator_code=${encodeURIComponent(regulatorCode)}` : ""
      }`
    ),

  getSourceRegister: () =>
    apiFetch<SourceRegisterEntry[]>("/regulatory/source-register"),

  listWeeklyReports: () => apiFetch<WeeklyReportSummary[]>("/reports"),

  getWeeklyReportDetail: (reportCode = "latest") =>
    apiFetch<WeeklyReportSummary>(`/reports/${encodeURIComponent(reportCode)}`),

  generateWeeklyReport: () =>
    apiFetch<any>("/reports/generate", { method: "POST" }),

  generateWeeklyReportAsync: () =>
    apiFetch<{ job_id: string; status: string; stage: string }>(
      "/reports/generate-async",
      { method: "POST" }
    ),

  getReportJobStatus: (jobId: string) =>
    apiFetch<{
      job_id: string;
      status: string;
      stage: string;
      report_code?: string;
      email_delivery_status?: string;
    }>(`/reports/jobs/${encodeURIComponent(jobId)}`),

  searchArchive: (q = "", documentType = "") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (documentType) params.set("document_type", documentType);
    const qs = params.toString();
    return apiFetch<any[]>(`/reports/archive/search${qs ? `?${qs}` : ""}`);
  },

  askAssistant: (question: string) =>
    apiFetch<AssistantAskResponse>("/assistant/ask", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),

  getQuotaProfile: () => apiFetch<any>("/webhooks/quota-profile"),

  updateQuotaProfile: (payload: {
    quota_tier: string;
    cooldown_seconds?: number;
    search_queries_limit?: number;
    max_search_results_per_query?: number;
    rss_max_results?: number;
    fred_history_limit?: number;
  }) =>
    apiFetch<any>("/webhooks/quota-profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getAlertPreferences: () => apiFetch<any>("/webhooks/preferences"),

  updateAlertPreferences: (payload: any) =>
    apiFetch<any>("/webhooks/preferences", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Stage 2-6: Data Accuracy Monitor, Historical Comparison, Research Memory, Forecast Accuracy & Knowledge Graph
  getDataAccuracyMonitor: () => apiFetch<any>("/intelligence/data-accuracy"),

  runLiveVerificationAudit: (forceLiveFetch = true) =>
    apiFetch<any>(
      `/intelligence/data-accuracy/audit?force_live_fetch=${forceLiveFetch}`,
      { method: "POST" }
    ),

  getHistoricalComparison: (horizon: "1W" | "1M" | "3M" | "6M" | "1Y" = "1M") =>
    apiFetch<any>(`/intelligence/historical-comparison?horizon=${horizon}`),

  getResearchMemory: (q = "", lookback = "ALL") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (lookback) params.set("lookback", lookback);
    return apiFetch<any>(`/intelligence/research-memory?${params.toString()}`);
  },

  getForecastAccuracy: () => apiFetch<any>("/intelligence/forecast-accuracy"),

  getWhatChanged: () => apiFetch<any>("/intelligence/what-changed"),

  getKnowledgeGraph: () => apiFetch<any>("/intelligence/knowledge-graph"),

  runCustomScenarioStressTest: (payload: {
    mpr_shock_bps: number;
    inflation_shock_bps: number;
    fx_depreciation_pct: number;
    crude_oil_price_usd: number;
    us_fed_shock_bps: number;
    govt_borrowing_shock_pct: number;
    portfolio_value_ngn: number;
  }) =>
    apiFetch<any>("/intelligence/scenario-stress-test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};


