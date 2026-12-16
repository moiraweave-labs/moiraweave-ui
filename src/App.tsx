import logoUrl from "./logo.svg";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Archive,
  Bell,
  Bot,
  CalendarClock,
  Box,
  LogIn,
  LogOut,
  Server,
  XCircle,
  KeyRound,
  Menu,
  X,
  UserPlus
} from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  api,
  clearToken,
  getToken,
  setToken
} from "./api";
import { useAuthProfile } from "./auth";
import { Panel } from "./components/common";
import { AgentConsole } from "./screens/Agents";
import { Artifacts } from "./screens/Artifacts";
import { Health } from "./screens/Health";
import { RunDetail } from "./screens/RunDetail";
import { Runs } from "./screens/Runs";
import { Schedules } from "./screens/Schedules";
import { Security } from "./screens/Security";
import { Workloads } from "./screens/Workloads";

function ScheduleAlerts({ closeMenu }: { closeMenu: () => void }) {
  const alerts = useQuery({
    queryKey: ["schedules", "attention-count"],
    queryFn: api.scheduleAttention,
    refetchInterval: 30000,
    refetchIntervalInBackground: true,
    retry: false
  });
  const count = alerts.data?.count ?? 0;
  useEffect(() => {
    const title = document.title;
    if (count) document.title = `(${count}) ${title}`;
    return () => { document.title = title; };
  }, [count]);
  if (!count) return null;
  const label = count === 1 ? "1 schedule needs attention" : `${count} schedules need attention`;
  return (
    <Link to="/schedules?state=attention" onClick={closeMenu} aria-label={label} title={label}
      className="schedule-alert ml-auto inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-400/10 px-1.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-400/20">
      <Bell size={14} aria-hidden />{count > 99 ? "99+" : count}
    </Link>
  );
}

function Shell() {
  const [token, updateToken] = useState(getToken());
  const auth = useAuthProfile();
  const canSchedule = auth.canAdmin && auth.profile.data?.credential_type === "jwt";
  const nav = [
    { to: "/", label: "Workloads", icon: Box },
    { to: "/runs", label: "Runs", icon: Activity },
    { to: "/agents", label: "Agents", icon: Bot },
    ...(canSchedule ? [{ to: "/schedules", label: "Schedules", icon: CalendarClock }] : []),
    { to: "/artifacts", label: "Artifacts", icon: Archive },
    { to: "/operations", label: "Operations", icon: Server },
    { to: "/security", label: "Security", icon: KeyRound }
  ];

  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const current = nav.find(item => item.to === pathname);
  const brand = <div className="brand"><img src={logoUrl} alt="" width="28" height="28" />MoiraWeave</div>;

  function onTokenChange(next: string) {
    queryClient.clear();
    if (next) setToken(next);
    else clearToken();
    updateToken(next);
    setMenu(false);
  }

  if (!token || auth.profile.error) {
    return (
      <main className="signin">
        <div className="w-full max-w-sm">
          {brand}
          {auth.profile.error && (
            <p role="alert" className="mb-4 text-sm text-red-300">Unable to verify your credentials. Sign in again.</p>
          )}
          <Login onLogin={onTokenChange} />
        </div>
      </main>
    );
  }

  return (
    <div className="shell" onKeyDown={event => { if (event.key === "Escape") setMenu(false); }}>
      <aside className="rail">
        <div className="flex items-center justify-between">
          {brand}
          {canSchedule && <ScheduleAlerts closeMenu={() => setMenu(false)} />}
          <button className="p-2 md:hidden" aria-label="Toggle navigation" aria-expanded={menu}
            aria-controls="primary" onClick={() => setMenu(!menu)}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <div id="primary" className={menu ? "rail-body expanded" : "rail-body"}>
          <nav aria-label="Main">
            {nav.map(({to, label, icon: Icon}) => (
              <NavLink key={to} to={to} end={to === "/"} onClick={() => setMenu(false)}>
                <Icon size={17} strokeWidth={1.7}/>{label}
              </NavLink>
            ))}
          </nav>
          <div className="account">
            <div className="min-w-0">
              <strong className="block truncate">{auth.subject || "Connecting…"}</strong>
              <span className="block truncate text-xs text-slate-400">
                {[auth.role !== auth.subject && auth.role, auth.teamId, auth.profile.data?.credential_type === "api_key" && "API key"].filter(Boolean).join(" · ")}
              </span>
            </div>
            <button title="Sign out" aria-label="Sign out" className="p-2 text-slate-400 hover:text-white" onClick={() => onTokenChange("")}>
              <LogOut size={17}/>
            </button>
          </div>
        </div>
      </aside>
      <main className="workspace">
        <h1>{current?.label ?? (pathname === "/schedules" ? "Schedules" : "Run details")}</h1>
            <Routes>
              <Route path="/" element={<Workloads />} />
              <Route path="/runs" element={<Runs />} />
              <Route path="/runs/:runId" element={<RunDetail />} />
              <Route path="/agents" element={<AgentConsole />} />
              <Route path="/schedules" element={canSchedule ? <Schedules /> : <p>Sign in as an administrator to view schedules.</p>} />
              <Route path="/artifacts" element={<Artifacts />} />
              <Route path="/operations" element={<Health />} />
              <Route path="/security" element={<Security />} />
            </Routes>
      </main>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const [mode, setMode] = useState<"signin" | "bootstrap">("signin");
  const [key, setKey] = useState("");
  const [username, setUsername] = useState("admin");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const login = useMutation({
    mutationFn: () =>
      mode === "bootstrap"
        ? api.bootstrapAdmin({
            subject: username,
            password,
            display_name: displayName || undefined
          })
        : api.login(username, password),
    onSuccess: (token) => onLogin(token.access_token)
  });

  function switchMode(next: "signin" | "bootstrap") {
    setMode(next);
    login.reset();
    setPassword("");
    if (next === "signin") {
      setUsername("admin");
      setDisplayName("");
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    login.mutate();
  }

  return (
    <div>
      <Panel title={mode === "signin" ? "Sign in" : "Create the first administrator"}>
        <form className="space-y-4 p-6" onSubmit={submit}>
          <div>
            <label
              className="block text-xs font-semibold tracking-normal text-slate-400 mb-1.5"
              htmlFor="login-username"
            >
              {mode === "bootstrap" ? "Admin subject" : "Username"}
            </label>
            <input
              id="login-username" required autoComplete="username"
              className="w-full rounded-lg border border-slate-800 bg-inset px-3.5 py-2 text-sm text-slate-200 outline-none transition-all focus:border-slate-700 focus:ring-1 focus:ring-slate-700"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={mode === "bootstrap" ? "owner" : "Username"}
            />
          </div>
          {mode === "bootstrap" && (
            <div>
              <label
                className="block text-xs font-semibold tracking-normal text-slate-400 mb-1.5"
                htmlFor="login-display-name"
              >
                Display name
              </label>
              <input
                id="login-display-name"
                className="w-full rounded-lg border border-slate-800 bg-inset px-3.5 py-2 text-sm text-slate-200 outline-none transition-all focus:border-slate-700 focus:ring-1 focus:ring-slate-700"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Owner"
              />
            </div>
          )}
          <div>
            <label
              className="block text-xs font-semibold tracking-normal text-slate-400 mb-1.5"
              htmlFor="login-password"
            >
              Password
            </label>
            <input
              id="login-password" required autoComplete={mode === "bootstrap" ? "new-password" : "current-password"}
              className="w-full rounded-lg border border-slate-800 bg-inset px-3.5 py-2 text-sm text-slate-200 outline-none transition-all focus:border-slate-700 focus:ring-1 focus:ring-slate-700"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
            />
          </div>
          {login.error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>
                {mode === "bootstrap"
                  ? "Bootstrap failed. Check that no admin exists and demo auth is disabled."
                  : "Login failed. Please check credentials."}
              </span>
            </div>
          )}
          <button disabled={login.isPending} className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-all">
            {mode === "bootstrap" ? (
              <UserPlus className="h-4 w-4" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            {mode === "bootstrap" ? "Create first admin" : "Sign in"}
          </button>
        </form>
      </Panel>
      <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm text-slate-300">
        <button type="button" aria-label={mode === "signin" ? "Use bootstrap mode" : "Use credential mode"}
          onClick={() => switchMode(mode === "signin" ? "bootstrap" : "signin")}>
          {mode === "signin" ? "Set up first admin" : "Back to sign in"}
        </button>
        <details className="key-login">
          <summary className="cursor-pointer">Use an API key</summary>
          <form className="mt-3 flex gap-2" onSubmit={event => {event.preventDefault(); if (key.trim()) onLogin(key.trim());}}>
            <input className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2" type="password"
              required autoComplete="off" placeholder="Bearer token" aria-label="API key or bearer token"
              value={key} onChange={event => setKey(event.target.value)} />
            <button className="flex items-center gap-2 rounded-md bg-slate-800 px-3"><KeyRound size={15}/>Connect</button>
          </form>
        </details>
      </div>
    </div>
  );
}

export default function App() {
  return <Shell />;
}
