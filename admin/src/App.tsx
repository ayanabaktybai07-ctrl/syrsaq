import React, { useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from "recharts";
import {
  MapPin,
  LayoutDashboard,
  Users,
  MessageSquare,
  Bell,
  History,
  LogOut,
  Search,
  Moon,
  AlertTriangle,
  CheckCircle2,
  Filter,
} from "lucide-react";
import { adminFetch, getStoredToken, setStoredToken } from "./api/adminApi";
import { HotspotArea, KyzylordaAdminMap, KyzylordaReportMapItem } from "./components/KyzylordaAdminMap";

interface MonitoringStats {
  total_reports_kyzylorda: number;
  lighting_reports_count: number;
  incident_reports_count: number;
  road_safety_reports_count: number;
  public_safety_reports_count: number;
  awaiting_verification_count: number;
  verified_reports_count: number;
  resolved_reports_count: number;
  reports_by_neighborhood: { area_id: number; neighborhood: string; count: number }[];
  reports_by_layer: { slug: string; name: string; count: number }[];
  reports_by_category: { name: string; count: number }[];
  reports_over_time: { date: string; count: number }[];
  hotspot_areas: HotspotArea[];
}

interface DashboardData {
  total_users: number;
  total_reports: number;
  new_reports: number;
  under_review_reports: number;
  confirmed_reports: number;
  total_ai_analyses: number;
  high_risk_analyses: number;
  recent_feedback_count: number;
  reports_by_category: { name: string; count: number }[];
  reports_by_region: { region: string; count: number }[];
  reports_over_time: { date: string; count: number }[];
  ai_risk_distribution: { level: string; count: number }[];
  user_activity: { date: string; users: number; analyses: number }[];
}

interface SafetyReportFull extends KyzylordaReportMapItem {
  description: string;
  recommendation_kk?: string;
  admin_notes?: string;
  contact_info?: string;
  is_demo: boolean;
  photo_path?: string;
  created_at: string;
  updated_at: string;
}

interface CityArea {
  id: number;
  name_kk: string;
}

interface LayerOption {
  slug: string;
  name_kk: string;
}

interface UserItem {
  id: number;
  email: string;
  role: string;
  is_active: boolean;
  is_suspended: boolean;
  created_at: string;
  profile?: { full_name: string; city?: string };
}

interface FeedbackItem {
  id: number;
  user_email?: string;
  category: string;
  message: string;
  rating: number;
  status: string;
  created_at: string;
  responses: { id: number; response_text: string; created_at: string }[];
}

interface NotificationItem {
  id: number;
  title_kk: string;
  body_kk: string;
  is_read: boolean;
  created_at: string;
}

interface AuditLogItem {
  id: number;
  admin_id?: number;
  action_type: string;
  target_type: string;
  target_id: number;
  previous_status?: string;
  new_status?: string;
  details?: string;
  created_at: string;
}

const CHART_PALETTE = ["#14283F", "#167C80", "#477DA9", "#C18A36", "#B94B4B", "#37846A"];

function BrandShieldLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <rect width="64" height="64" rx="10" fill="#18232F" stroke="#167C80" strokeWidth="2.5" />
      <path d="M32 10L50 16.5V32C50 43.2 42.6 51.5 32 54.5C21.4 51.5 14 43.2 14 32V16.5L32 10Z" fill="#14283F" stroke="#167C80" strokeWidth="2.2" />
      <line x1="32" y1="20" x2="32" y2="43" stroke="#167C80" strokeWidth="2.2" />
      <path d="M23 28L32 23L41 28" stroke="#FFFFFF" strokeWidth="2.2" />
    </svg>
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [tab, setTab] = useState<"kyzylorda" | "dashboard" | "users" | "feedback" | "notifications" | "audit">("kyzylorda");

  const [monitoring, setMonitoring] = useState<MonitoringStats | null>(null);
  const [cityReports, setCityReports] = useState<SafetyReportFull[]>([]);
  const [areas, setAreas] = useState<CityArea[]>([]);
  const [layers, setLayers] = useState<LayerOption[]>([]);
  const [nightMode, setNightMode] = useState(false);

  // Kyzylorda Filters
  const [layerFilter, setLayerFilter] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [verFilter, setVerFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  // Moderation Modal
  const [selectedReport, setSelectedReport] = useState<SafetyReportFull | null>(null);
  const [modStatus, setModStatus] = useState("Тексерілуде");
  const [modVer, setModVer] = useState("Тексерілуде");
  const [modSource, setModSource] = useState("Расталған азаматтық хабарлама");
  const [modRec, setModRec] = useState("");
  const [modNotes, setModNotes] = useState("");

  // General Admin Tabs
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [fbReply, setFbReply] = useState<Record<number, string>>({});

  const loadKyzylordaData = async () => {
    const params = new URLSearchParams();
    if (layerFilter) params.append("layer_slug", layerFilter);
    if (areaFilter) params.append("area_id", areaFilter);
    if (verFilter) params.append("verification_status", verFilter);
    if (statusFilter) params.append("status", statusFilter);
    if (search.trim()) params.append("search", search.trim());

    const [stats, reps, areaList, layerList] = await Promise.all([
      adminFetch<MonitoringStats>("/admin/kyzylorda/monitoring"),
      adminFetch<SafetyReportFull[]>(`/admin/kyzylorda/reports?${params.toString()}`),
      adminFetch<CityArea[]>("/map/areas"),
      adminFetch<LayerOption[]>("/map/layers"),
    ]);
    setMonitoring(stats);
    setCityReports(reps);
    setAreas(areaList);
    setLayers(layerList);
  };

  const loadTabData = async () => {
    try {
      if (tab === "kyzylorda") {
        await loadKyzylordaData();
      } else if (tab === "dashboard") {
        setDashboard(await adminFetch<DashboardData>("/admin/dashboard"));
      } else if (tab === "users") {
        const q = search ? `?search=${encodeURIComponent(search)}` : "";
        setUsers(await adminFetch<UserItem[]>(`/admin/users${q}`));
      } else if (tab === "feedback") {
        setFeedbacks(await adminFetch<FeedbackItem[]>("/admin/feedback"));
      } else if (tab === "notifications") {
        setNotifications(await adminFetch<NotificationItem[]>("/admin/notifications"));
      } else if (tab === "audit") {
        setAuditLogs(await adminFetch<AuditLogItem[]>("/admin/audit-logs"));
      }
    } catch (e: any) {
      if (e.message.includes("401") || e.message.includes("Сессия")) {
        setStoredToken(null);
        setToken(null);
      }
    }
  };

  useEffect(() => {
    if (token) loadTabData();
  }, [token, tab, layerFilter, areaFilter, verFilter, statusFilter]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      const res = await adminFetch<{ access_token: string; role: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (res.role !== "ADMIN") {
        setAuthError("Бұл панельге тек уәкілетті әкімшілерге ғана кіруге рұқсат етілген.");
        return;
      }
      setStoredToken(res.access_token);
      setToken(res.access_token);
    } catch (err: any) {
      setAuthError(err.message || "Авторизация қатесі.");
    }
  };

  const openModeration = (rep: SafetyReportFull) => {
    setSelectedReport(rep);
    setModStatus(rep.status);
    setModVer(rep.verification_status);
    setModSource(rep.data_source);
    setModRec(rep.recommendation_kk || "");
    setModNotes(rep.admin_notes || "");
  };

  const handleSaveModeration = async () => {
    if (!selectedReport) return;
    await adminFetch(`/admin/kyzylorda/reports/${selectedReport.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: modStatus,
        verification_status: modVer,
        data_source: modSource,
        recommendation_kk: modRec,
        admin_notes: modNotes,
      }),
    });
    setSelectedReport(null);
    await loadKyzylordaData();
  };

  const handleToggleSuspend = async (u: UserItem) => {
    await adminFetch(`/admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_suspended: !u.is_suspended }),
    });
    loadTabData();
  };

  const handleFeedbackUpdate = async (fbId: number, status: string) => {
    await adminFetch(`/admin/feedback/${fbId}`, {
      method: "PATCH",
      body: JSON.stringify({ status, response_text: fbReply[fbId] || undefined }),
    });
    loadTabData();
  };

  if (!token) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#14283F", padding: 20 }}>
        <form onSubmit={handleLogin} style={{ background: "#FFFFFF", padding: 32, borderRadius: 10, border: "1px solid #23374D", width: "100%", maxWidth: 410 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <BrandShieldLogo size={38} />
            <div>
              <h1 style={{ margin: 0, fontSize: 18, color: "#14283F", fontWeight: 800 }}>Заң мен тәртіп</h1>
              <div style={{ fontSize: 12, color: "#718096", marginTop: 2 }}>Қызылорда қаласы • Әкімшілік мониторинг</div>
            </div>
          </div>
          {authError && (
            <div style={{ background: "#FDF2F2", border: "1px solid #F5C2C2", color: "#B94B4B", padding: 10, borderRadius: 6, fontSize: 12.5, marginBottom: 14 }}>
              {authError}
            </div>
          )}
          <label style={labelStyle}>Қызметтік электрондық пошта</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={inputStyle} placeholder="admin@zanmentartip.kz" />
          <label style={labelStyle}>Құпиясөз</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={inputStyle} placeholder="••••••••" />
          <button type="submit" style={{ ...primaryBtnStyle, width: "100%", justifyContent: "center", padding: "11px 16px", marginTop: 6 }}>
            Жүйеге кіру
          </button>
        </form>
      </div>
    );
  }

  const navItems = [
    { key: "kyzylorda", label: "Қызылорда мониторингі", icon: MapPin },
    { key: "dashboard", label: "Жалпы аналитика", icon: LayoutDashboard },
    { key: "users", label: "Пайдаланушылар", icon: Users },
    { key: "feedback", label: "Пайдаланушылардың пікірлері", icon: MessageSquare },
    { key: "notifications", label: "Хабарламалар", icon: Bell },
    { key: "audit", label: "Аудит журналы", icon: History },
  ] as const;

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F3F5F7" }}>
      {/* Enterprise Sidebar */}
      <aside style={{ width: 264, background: "#14283F", color: "#FFFFFF", padding: "20px 16px", display: "flex", flexDirection: "column", justifyContent: "space-between", borderRight: "1px solid #23374D" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 11, paddingBottom: 18, marginBottom: 18, borderBottom: "1px solid #23374D" }}>
            <BrandShieldLogo size={34} />
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, letterSpacing: 0.2 }}>Заң мен тәртіп</div>
              <div style={{ fontSize: 11, color: "#94A3B8" }}>Қызылорда Smart City</div>
            </div>
          </div>

          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#718096", letterSpacing: 0.8, marginBottom: 8, paddingLeft: 10 }}>
            БАСҚАРУ БӨЛІМДЕРІ
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => { setSearch(""); setTab(item.key); }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "10px 12px",
                    borderRadius: 7,
                    border: active ? "1px solid #167C80" : "1px solid transparent",
                    cursor: "pointer",
                    textAlign: "left",
                    fontSize: 13,
                    fontWeight: active ? 700 : 500,
                    background: active ? "#23374D" : "transparent",
                    color: active ? "#FFFFFF" : "#CBD5E1",
                  }}
                >
                  <Icon size={16} color={active ? "#167C80" : "#94A3B8"} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <button
          onClick={() => { setStoredToken(null); setToken(null); }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "transparent",
            color: "#E5A3A3",
            border: "1px solid #3B2F3B",
            padding: "9px 12px",
            borderRadius: 7,
            cursor: "pointer",
            fontWeight: 600,
            fontSize: 13,
          }}
        >
          <LogOut size={16} />
          <span>Жүйеден шығу</span>
        </button>
      </aside>

      {/* Main Workspace */}
      <main style={{ flex: 1, padding: "24px 28px", overflowY: "auto" }}>
        {tab === "kyzylorda" && monitoring && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#167C80", letterSpacing: 0.7 }}>
                  ҚАЛАЛЫҚ GIS МОНИТОРИНГ • 44.8488° N, 65.4823° E
                </div>
                <h2 style={{ margin: "4px 0 0", fontSize: 22, color: "#14283F" }}>
                  Қызылорда қаласының қауіпсіздік мониторингі
                </h2>
              </div>
              <button
                onClick={() => setNightMode((n) => !n)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 14px",
                  borderRadius: 7,
                  border: "1px solid #DCE2E8",
                  background: nightMode ? "#14283F" : "#FFFFFF",
                  color: nightMode ? "#FFFFFF" : "#192A3A",
                  fontWeight: 600,
                  fontSize: 12.5,
                  cursor: "pointer",
                }}
              >
                <Moon size={15} color={nightMode ? "#C18A36" : "#718096"} />
                <span>Түнгі қауіпсіздік режимі</span>
              </button>
            </div>

            {/* KPI Strip — Restrained GovTech Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))", gap: 12, marginBottom: 20 }}>
              <MetricCard label="Қызылордадағы барлық өтініш" value={monitoring.total_reports_kyzylorda} />
              <MetricCard label="Көше жарықтандыруы" value={monitoring.lighting_reports_count} accent="#C18A36" />
              <MetricCard label="Оқиғалар" value={monitoring.incident_reports_count} accent="#B94B4B" />
              <MetricCard label="Жол қауіпсіздігі" value={monitoring.road_safety_reports_count} accent="#D97736" />
              <MetricCard label="Тексеруді күтуде" value={monitoring.awaiting_verification_count} accent="#477DA9" />
              <MetricCard label="Шешілгендер" value={monitoring.resolved_reports_count} accent="#37846A" />
            </div>

            {/* Map + Hotspot Areas Panel */}
            <div style={{ display: "grid", gridTemplateColumns: "2.2fr 1fr", gap: 16, marginBottom: 20 }}>
              <div style={panelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <h3 style={{ margin: 0, fontSize: 14.5, color: "#14283F" }}>Интерактивті қала картасы (OpenStreetMap)</h3>
                  <span style={{ fontSize: 12, color: "#718096" }}>Көрсетілген нысандар: {cityReports.length}</span>
                </div>
                <KyzylordaAdminMap
                  reports={cityReports}
                  hotspots={monitoring.hotspot_areas}
                  nightMode={nightMode}
                  onSelectReport={(r) => {
                    const found = cityReports.find((c) => c.id === r.id);
                    if (found) openModeration(found);
                  }}
                />
              </div>

              <div style={panelStyle}>
                <h3 style={{ margin: "0 0 12px", fontSize: 14.5, color: "#14283F", display: "flex", alignItems: "center", gap: 6 }}>
                  <AlertTriangle size={16} color="#C18A36" />
                  <span>Бірнеше расталған өтініші бар аудандар</span>
                </h3>
                {monitoring.hotspot_areas.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {monitoring.hotspot_areas.map((h) => (
                      <div key={h.area_id} style={{ padding: 11, borderRadius: 7, border: "1px solid #DCE2E8", background: "#F8FAFC" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13 }}>
                          <span>{h.neighborhood}</span>
                          <span style={{ color: "#B94B4B" }}>{h.verified_count} расталған</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: "#718096", marginTop: 3 }}>
                          Шешілмеген расталған хабарламалар шоғырлануы
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 12.5, color: "#718096", display: "flex", gap: 8, alignItems: "center" }}>
                    <CheckCircle2 size={16} color="#37846A" />
                    <span>Қазіргі уақытта бірнеше расталған мәселесі бар шоғырлану аумағы жоқ.</span>
                  </div>
                )}

                <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid #DCE2E8" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#14283F", marginBottom: 8 }}>Қабаттар бойынша бөлініс</div>
                  {monitoring.reports_by_layer.map((l) => (
                    <div key={l.slug} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, padding: "4px 0", color: "#192A3A" }}>
                      <span>{l.name}</span>
                      <strong>{l.count}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Analytical Charts */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
              <div style={panelStyle}>
                <h4 style={{ margin: "0 0 12px", fontSize: 14, color: "#14283F" }}>Аудандар бойынша өтініштер</h4>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={monitoring.reports_by_neighborhood}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="neighborhood" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#14283F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={panelStyle}>
                <h4 style={{ margin: "0 0 12px", fontSize: 14, color: "#14283F" }}>Соңғы 7 күндегі өтініштер динамикасы</h4>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={monitoring.reports_over_time}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="count" stroke="#167C80" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Filters & Report Moderation Table */}
            <div style={panelStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 14.5, color: "#14283F" }}>
                  <Filter size={16} color="#167C80" />
                  <span>Қалалық өтініштер тізілімі</span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select value={layerFilter} onChange={(e) => setLayerFilter(e.target.value)} style={filterSelectStyle}>
                    <option value="">Барлық қабаттар</option>
                    {layers.map((l) => <option key={l.slug} value={l.slug}>{l.name_kk}</option>)}
                  </select>
                  <select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} style={filterSelectStyle}>
                    <option value="">Барлық аудандар</option>
                    {areas.map((a) => <option key={a.id} value={a.id}>{a.name_kk}</option>)}
                  </select>
                  <select value={verFilter} onChange={(e) => setVerFilter(e.target.value)} style={filterSelectStyle}>
                    <option value="">Барлық растаулар</option>
                    <option value="Тексерілуде">Тексерілуде</option>
                    <option value="Расталды">Расталды</option>
                    <option value="Қабылданбады">Қабылданбады</option>
                  </select>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={filterSelectStyle}>
                    <option value="">Барлық мәртебелер</option>
                    {["Жаңа", "Тексерілуде", "Расталды", "Шешілді", "Қабылданбады"].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Іздеу..."
                    style={{ ...filterSelectStyle, width: 170 }}
                  />
                  <button onClick={loadKyzylordaData} style={primaryBtnStyle}>
                    <Search size={14} /> Іздеу
                  </button>
                </div>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: "left", borderBottom: "1px solid #DCE2E8", background: "#F8FAFC" }}>
                      <th style={thStyle}>Код</th>
                      <th style={thStyle}>Қабат / Санат</th>
                      <th style={thStyle}>Аудан</th>
                      <th style={thStyle}>Тақырып</th>
                      <th style={thStyle}>Дереккөз</th>
                      <th style={thStyle}>Растау</th>
                      <th style={thStyle}>Мәртебе</th>
                      <th style={thStyle}>Әрекет</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cityReports.map((r) => (
                      <tr key={r.id} style={{ borderBottom: "1px solid #EDF2F7" }}>
                        <td style={{ ...tdStyle, fontWeight: 700, color: "#14283F" }}>{r.tracking_code}</td>
                        <td style={tdStyle}>
                          <div style={{ fontWeight: 600 }}>{r.category_name_kk}</div>
                          <div style={{ fontSize: 11.5, color: "#718096" }}>{r.layer_name_kk}</div>
                        </td>
                        <td style={tdStyle}>{r.area_name_kk || "Қызылорда"}</td>
                        <td style={{ ...tdStyle, maxWidth: 260 }}>{r.title}</td>
                        <td style={{ ...tdStyle, fontSize: 12, color: "#475569" }}>{r.data_source}</td>
                        <td style={tdStyle}><Badge text={r.verification_status} /></td>
                        <td style={tdStyle}><Badge text={r.status} /></td>
                        <td style={tdStyle}>
                          <button onClick={() => openModeration(r)} style={secondaryBtnStyle}>Модерация</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "dashboard" && dashboard && (
          <div>
            <h2 style={{ marginTop: 0, color: "#14283F" }}>Жалпы платформа аналитикасы</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))", gap: 12, marginBottom: 20 }}>
              <MetricCard label="Тіркелген азаматтар" value={dashboard.total_users} />
              <MetricCard label="Барлық өтініштер" value={dashboard.total_reports} />
              <MetricCard label="Расталған өтініштер" value={dashboard.confirmed_reports} accent="#37846A" />
              <MetricCard label="AI талдаулар саны" value={dashboard.total_ai_analyses} accent="#167C80" />
              <MetricCard label="Жоғары қауіпті AI талдаулар" value={dashboard.high_risk_analyses} accent="#B94B4B" />
              <MetricCard label="Жаңа пікірлер" value={dashboard.recent_feedback_count} accent="#C18A36" />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div style={panelStyle}>
                <h4 style={{ margin: "0 0 12px" }}>AI тәуекел деңгейлерінің бөлінісі</h4>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={dashboard.ai_risk_distribution} dataKey="count" nameKey="level" outerRadius={85} label>
                      {dashboard.ai_risk_distribution.map((_, idx) => (
                        <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div style={panelStyle}>
                <h4 style={{ margin: "0 0 12px" }}>Пайдаланушы белсенділігі (7 күн)</h4>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={dashboard.user_activity}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="analyses" name="AI талдау" fill="#167C80" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="users" name="Жаңа тіркелу" fill="#14283F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {tab === "users" && (
          <div>
            <h2 style={{ marginTop: 0, color: "#14283F" }}>Пайдаланушыларды басқару</h2>
            <div style={panelStyle}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ textAlign: "left", borderBottom: "1px solid #DCE2E8", background: "#F8FAFC" }}>
                    <th style={thStyle}>ID</th>
                    <th style={thStyle}>Аты-жөні</th>
                    <th style={thStyle}>Email</th>
                    <th style={thStyle}>Қала</th>
                    <th style={thStyle}>Рөлі</th>
                    <th style={thStyle}>Күйі</th>
                    <th style={thStyle}>Әрекет</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} style={{ borderBottom: "1px solid #EDF2F7" }}>
                      <td style={tdStyle}>{u.id}</td>
                      <td style={tdStyle}>{u.profile?.full_name || "-"}</td>
                      <td style={tdStyle}>{u.email}</td>
                      <td style={tdStyle}>{u.profile?.city || "Қызылорда"}</td>
                      <td style={tdStyle}>{u.role}</td>
                      <td style={tdStyle}><Badge text={u.is_suspended ? "Бұғатталған" : "Белсенді"} /></td>
                      <td style={tdStyle}>
                        {u.role !== "ADMIN" && (
                          <button
                            onClick={() => handleToggleSuspend(u)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: 6,
                              border: "none",
                              cursor: "pointer",
                              color: "#FFFFFF",
                              fontWeight: 600,
                              fontSize: 12,
                              background: u.is_suspended ? "#37846A" : "#B94B4B",
                            }}
                          >
                            {u.is_suspended ? "Ашу" : "Бұғаттау"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "feedback" && (
          <div>
            <h2 style={{ marginTop: 0, color: "#14283F" }}>Пайдаланушылардың пікірлері</h2>
            <div style={{ display: "grid", gap: 12 }}>
              {feedbacks.map((fb) => (
                <div key={fb.id} style={panelStyle}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <strong>{fb.category} • {fb.user_email} (Баға: {fb.rating}/5)</strong>
                    <Badge text={fb.status} />
                  </div>
                  <p style={{ margin: "4px 0 12px", fontSize: 13.5 }}>{fb.message}</p>
                  {fb.responses.map((res) => (
                    <div key={res.id} style={{ background: "#F3F5F7", border: "1px solid #DCE2E8", padding: 10, borderRadius: 6, marginBottom: 8, fontSize: 12.5 }}>
                      <strong>Әкімші жауабы:</strong> {res.response_text}
                    </div>
                  ))}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input
                      value={fbReply[fb.id] || ""}
                      onChange={(e) => setFbReply({ ...fbReply, [fb.id]: e.target.value })}
                      placeholder="Жауап мәтінін енгізіңіз..."
                      style={{ ...inputStyle, flex: 1, marginBottom: 0 }}
                    />
                    <button onClick={() => handleFeedbackUpdate(fb.id, "Қаралуда")} style={secondaryBtnStyle}>Қаралуда</button>
                    <button onClick={() => handleFeedbackUpdate(fb.id, "Жауап берілді")} style={primaryBtnStyle}>Жауап беру</button>
                    <button onClick={() => handleFeedbackUpdate(fb.id, "Жабылды")} style={secondaryBtnStyle}>Жабу</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "notifications" && (
          <div>
            <h2 style={{ marginTop: 0, color: "#14283F" }}>Әкімшілік хабарламалар</h2>
            <div style={{ display: "grid", gap: 10 }}>
              {notifications.map((n) => (
                <div key={n.id} style={panelStyle}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{n.title_kk}</div>
                  <div style={{ color: "#718096", fontSize: 13, marginTop: 4 }}>{n.body_kk}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "audit" && (
          <div>
            <h2 style={{ marginTop: 0, color: "#14283F" }}>Әкімшілік аудит журналы</h2>
            <div style={panelStyle}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ textAlign: "left", borderBottom: "1px solid #DCE2E8", background: "#F8FAFC" }}>
                    <th style={thStyle}>Әрекет</th>
                    <th style={thStyle}>Нысан</th>
                    <th style={thStyle}>Бұрынғы күй</th>
                    <th style={thStyle}>Жаңа күй</th>
                    <th style={thStyle}>Жазба</th>
                    <th style={thStyle}>Уақыты</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id} style={{ borderBottom: "1px solid #EDF2F7" }}>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{log.action_type}</td>
                      <td style={tdStyle}>{log.target_type} #{log.target_id}</td>
                      <td style={tdStyle}>{log.previous_status || "-"}</td>
                      <td style={tdStyle}>{log.new_status || "-"}</td>
                      <td style={tdStyle}>{log.details || "-"}</td>
                      <td style={tdStyle}>{new Date(log.created_at).toLocaleString("kk-KZ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Moderation Modal */}
      {selectedReport && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(20, 40, 63, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 9999 }}>
          <div style={{ background: "#FFFFFF", borderRadius: 10, border: "1px solid #DCE2E8", padding: 24, width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#167C80", marginBottom: 4 }}>
              {selectedReport.tracking_code} • {selectedReport.layer_name_kk}
            </div>
            <h3 style={{ margin: "0 0 8px", color: "#14283F" }}>{selectedReport.title}</h3>
            <p style={{ fontSize: 13, color: "#475569", margin: "0 0 12px", lineHeight: 1.5 }}>{selectedReport.description}</p>
            <div style={{ fontSize: 12, color: "#718096", background: "#F3F5F7", padding: 10, borderRadius: 6, marginBottom: 14 }}>
              <strong>Аудан:</strong> {selectedReport.area_name_kk} • <strong>Орын:</strong> {selectedReport.approx_location || "-"} ({selectedReport.latitude.toFixed(4)}, {selectedReport.longitude.toFixed(4)})
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label style={labelStyle}>Өтініш мәртебесі</label>
                <select value={modStatus} onChange={(e) => setModStatus(e.target.value)} style={inputStyle}>
                  {["Жаңа", "Тексерілуде", "Расталды", "Шешілді", "Қабылданбады"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Растау деңгейі</label>
                <select value={modVer} onChange={(e) => setModVer(e.target.value)} style={inputStyle}>
                  {["Тексерілуде", "Расталды", "Қабылданбады"].map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            </div>

            <label style={labelStyle}>Дереккөз жіктемесі</label>
            <select value={modSource} onChange={(e) => setModSource(e.target.value)} style={inputStyle}>
              {["Ресми дерек", "Расталған азаматтық хабарлама", "Тексерілмеген хабарлама", "Белгісіз ақпарат"].map((src) => (
                <option key={src} value={src}>{src}</option>
              ))}
            </select>

            <label style={labelStyle}>Азаматтарға арналған қауіпсіздік ұсынысы</label>
            <textarea value={modRec} onChange={(e) => setModRec(e.target.value)} style={{ ...inputStyle, height: 64, paddingTop: 8 }} />

            <label style={labelStyle}>Ішкі модерация жазбасы (тек әкімшілер көреді)</label>
            <textarea value={modNotes} onChange={(e) => setModNotes(e.target.value)} style={{ ...inputStyle, height: 64, paddingTop: 8 }} />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
              <button onClick={() => setSelectedReport(null)} style={secondaryBtnStyle}>Болдырмау</button>
              <button onClick={handleSaveModeration} style={primaryBtnStyle}>Өзгерістерді сақтау</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, accent = "#14283F" }: { label: string; value: number; accent?: string }) {
  return (
    <div style={{ background: "#FFFFFF", padding: "14px 16px", borderRadius: 8, border: "1px solid #DCE2E8", borderTop: `3px solid ${accent}` }}>
      <div style={{ fontSize: 12, color: "#718096", marginBottom: 6, fontWeight: 500 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: "#192A3A" }}>{value}</div>
    </div>
  );
}

function Badge({ text }: { text: string }) {
  let color = "#477DA9";
  if (text === "Расталды" || text === "Шешілді" || text === "Белсенді" || text === "Жауап берілді") color = "#37846A";
  else if (text === "Қабылданбады" || text === "Бұғатталған") color = "#B94B4B";
  else if (text === "Тексерілуде" || text === "Қаралуда") color = "#C18A36";
  return (
    <span style={{ display: "inline-block", padding: "3px 8px", borderRadius: 5, fontSize: 11.5, fontWeight: 600, background: `${color}18`, color, border: `1px solid ${color}40` }}>
      {text}
    </span>
  );
}

const panelStyle: React.CSSProperties = {
  background: "#FFFFFF",
  padding: 18,
  borderRadius: 8,
  border: "1px solid #DCE2E8",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 6,
  border: "1px solid #DCE2E8",
  marginBottom: 12,
  fontSize: 13.5,
  color: "#192A3A",
  background: "#FFFFFF",
};

const filterSelectStyle: React.CSSProperties = {
  padding: "7px 10px",
  borderRadius: 6,
  border: "1px solid #DCE2E8",
  fontSize: 12.5,
  color: "#192A3A",
  background: "#FFFFFF",
};

const thStyle: React.CSSProperties = { padding: "10px 10px", color: "#718096", fontSize: 11.5, fontWeight: 700, textTransform: "uppercase" };
const tdStyle: React.CSSProperties = { padding: "10px 10px", color: "#192A3A" };
const labelStyle: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 700, color: "#192A3A", marginBottom: 4 };
const primaryBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  background: "#14283F",
  color: "#FFFFFF",
  border: "none",
  borderRadius: 6,
  padding: "8px 14px",
  fontWeight: 600,
  fontSize: 12.5,
  cursor: "pointer",
};
const secondaryBtnStyle: React.CSSProperties = {
  background: "#F3F5F7",
  color: "#192A3A",
  border: "1px solid #DCE2E8",
  borderRadius: 6,
  padding: "7px 12px",
  fontWeight: 600,
  fontSize: 12,
  cursor: "pointer",
};
