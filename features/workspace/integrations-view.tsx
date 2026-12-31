"use client";

import { CalendarDays, Code2, ExternalLink, Github, Loader2, Music, Plug, RefreshCw, Unplug } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { hasSupabaseConfig } from "@/lib/supabase/client";
import { isLocalWorkspaceId } from "./workspace-service";

type OAuthProvider = "github" | "spotify" | "google_calendar";
type ProviderStatus = { provider: OAuthProvider; configured: boolean; connection: null | { external_account_name: string | null; scopes: string[]; updated_at: string } };
const catalog: Record<OAuthProvider, { name: string; description: string; icon: typeof Plug; envVars: string[] }> = {
  github: { name: "GitHub", description: "Connect repositories, issues, and engineering delivery context.", icon: Github, envVars: ["GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_CLIENT_SECRET"] },
  spotify: { name: "Spotify", description: "Connect a Spotify account and check current playback status.", icon: Music, envVars: ["SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET"] },
  google_calendar: { name: "Google Calendar", description: "Bring upcoming events and availability into CrewVilla meetings.", icon: CalendarDays, envVars: ["GOOGLE_CALENDAR_CLIENT_ID", "GOOGLE_CALENDAR_CLIENT_SECRET"] },
};
const oauthOrder: OAuthProvider[] = ["github", "spotify", "google_calendar"];

export function IntegrationsView({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const [providers, setProviders] = useState<ProviderStatus[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<OAuthProvider | null>(null); const [notice, setNotice] = useState<string | null>(null);
  const [storageUnconfigured, setStorageUnconfigured] = useState(false);
  const [setupOpenFor, setSetupOpenFor] = useState<OAuthProvider | null>(null);
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    setStorageUnconfigured(false);
    const localProviders = () => oauthOrder.map((provider) => ({ provider, configured: false, connection: null }));
    if ((hasSupabaseConfig && isLocalWorkspaceId(workspaceId)) || (hasSupabaseConfig && !isLocalWorkspaceId(workspaceId) && !canManage)) {
      setProviders(localProviders());
      setLoading(false);
      return;
    }
    try {
      const response = await fetch(`/api/integrations?workspaceId=${encodeURIComponent(workspaceId)}`, { cache: "no-store" });
      const body = (await response.json().catch(() => ({}))) as { error?: string; providers?: ProviderStatus[]; storageConfigured?: boolean };
      if (!response.ok || !body.providers) throw new Error(body.error || "Could not load integrations");
      setProviders(body.providers.filter((item): item is ProviderStatus => item.provider in catalog));
      if (hasSupabaseConfig && body.storageConfigured === false) {
        setStorageUnconfigured(true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load integrations");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, canManage]);
  useEffect(() => { void reload(); }, [reload]);
  const disconnect = async (provider: OAuthProvider) => { setActiveProvider(provider); setError(null); setNotice(null); try { const response = await fetch("/api/integrations", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId, provider }) }); if (!response.ok) { const body = (await response.json().catch(() => ({}))) as { error?: string }; throw new Error(body.error || "Could not disconnect integration"); } await reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not disconnect integration"); } finally { setActiveProvider(null); } };
  const sync = async (provider: OAuthProvider) => { setActiveProvider(provider); setError(null); setNotice(null); try { const response = await fetch(`/api/integrations/${provider}/sync`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspaceId }) }); const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string }; if (!response.ok) throw new Error(body.error || "Could not sync integration"); setNotice(`${catalog[provider].name}: ${body.message || "Synced"}`); } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sync integration"); } finally { setActiveProvider(null); } };
  const openVsCode = () => {
    setError(null);
    setNotice("VS Code: Opening local editor (vscode://).");
    window.location.assign("vscode://");
  };
  const githubStatus = providers.find((item) => item.provider === "github");
  const remainingOAuth = providers.filter((item) => item.provider !== "github");
  const renderOAuthCard = (status: ProviderStatus) => {
    const item = catalog[status.provider];
    const Icon = item.icon;
    const busy = activeProvider === status.provider;
    return (
      <article key={status.provider} className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5">
        <div className="flex items-start justify-between">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
            <Icon size={20} />
          </span>
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${status.connection ? "bg-emerald-100 text-emerald-800" : status.configured ? "bg-blue-100 text-blue-800" : "bg-black/5 text-[#68736b]"}`}>
            {status.connection ? "Connected" : status.configured ? "Ready" : "Needs setup"}
          </span>
        </div>
        <h3 className="mt-4 font-bold">{item.name}</h3>
        <p className="mt-2 min-h-10 text-sm leading-5 text-[#68736b]">{item.description}</p>
        {status.connection ? (
          <div className="mt-5">
            <div className="mb-3 text-xs text-[#4b5a52]">
              Connected to <strong>{status.connection.external_account_name || item.name}</strong>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" onClick={() => void sync(status.provider)} disabled={!canManage || busy}>
                {busy ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />} Sync now
              </Button>
              <Button type="button" variant="outline" onClick={() => void disconnect(status.provider)} disabled={!canManage || busy}>
                <Unplug size={16} /> Disconnect
              </Button>
            </div>
          </div>
        ) : status.configured ? (
          <Button type="button" className="mt-5 w-full" disabled={!canManage} onClick={() => window.location.assign(`/api/integrations/${status.provider}/connect?workspaceId=${encodeURIComponent(workspaceId)}`)}>
            <Plug size={16} /> Connect {item.name}
          </Button>
        ) : (
          <div className="mt-5 space-y-2">
            <Button type="button" variant="outline" className="w-full" onClick={() => setSetupOpenFor((cur) => (cur === status.provider ? null : status.provider))}>
              <Plug size={16} /> {setupOpenFor === status.provider ? "Hide setup guide" : "Setup guide"}
            </Button>
            {setupOpenFor === status.provider && (
              <div className="rounded-xl border border-black/10 bg-white p-3 text-xs text-[#4b5a52] space-y-1.5">
                <div className="font-bold text-[#17211b]">Required server environment variables:</div>
                <div className="font-mono text-[11px]">{item.envVars.join(", ")}</div>
                <div className="text-[11px] text-[#68736b]">Callback: <code className="font-mono">/api/integrations/{status.provider}/callback</code></div>
              </div>
            )}
          </div>
        )}
      </article>
    );
  };
  return <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-7"><div><div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#4b7a5e]"><Plug size={15} /> INTEGRATIONS</div><h2 className="mt-2 text-3xl font-bold">Connect your operating stack</h2><p className="mt-1 text-sm text-[#68736b]">OAuth tokens are encrypted server-side and never exposed to browser storage.</p></div>{!canManage && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Only owners and admins can manage workspace integrations.</div>}{canManage && storageUnconfigured && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Server integration credentials (<code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code> and provider OAuth keys) are not configured yet.</div>}{error && <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}{notice && <div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</div>}{loading ? <div className="grid place-items-center p-16"><Loader2 className="animate-spin" /></div> : <div className="grid gap-4 md:grid-cols-2">{githubStatus ? renderOAuthCard(githubStatus) : null}<article key="vscode" className="rounded-[24px] border border-black/[.07] bg-[#fffdf7] p-5"><div className="flex items-start justify-between"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]"><Code2 size={20} /></span><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase text-emerald-800">Local app</span></div><h3 className="mt-4 font-bold">VS Code</h3><p className="mt-2 min-h-10 text-sm leading-5 text-[#68736b]">Launch your local Visual Studio Code editor directly from CrewVilla.</p><Button type="button" variant="outline" className="mt-5 w-full" onClick={openVsCode}><ExternalLink size={16} /> Open VS Code</Button></article>{remainingOAuth.map(renderOAuthCard)}</div>}</div>;
}
