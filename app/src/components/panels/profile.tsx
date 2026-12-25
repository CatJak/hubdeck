import { api, type EngineView, type Metric, METRICS, moveHub, type Profile } from "../../engine";
import { type Key, localizeError, t, useLanguage } from "../../i18n";
import { useEffect, useState } from "react";
import { AppLinks, controlLabel, movedNote, useApps, useProfileDraft } from "./profiles";
import { PanelHead } from "./parts";
import { pickImage } from "../Inspector";
import { Icon } from "../Icon";
import { confirmed, open, save } from "../../confirm";
import { keepImported } from "./banner";

/** Which hubs a profile switches when it takes over (its app in front, picked, tried): every hub,
 * or the ones ticked; the other hubs keep what they showed. Only with more than one hub. */
function ProfileHubs({ draft, hubs, label, onChange }: { draft: Profile; hubs: number[]; label: (hub: number) => string; onChange: (change: Partial<Profile>) => void }) {
  const bound = draft.hubs ?? [];
  // a hub the profile is bound to that is not attached now stays in the list
  const all = [...new Set([...hubs, ...bound])].sort((a, b) => a - b);
  const set = async (next: number[]) => {
    const sorted = [...new Set(next)].sort((a, b) => a - b);
    let p: Profile = { ...draft, hubs: sorted.length ? sorted : undefined };
    // bound to one hub before and after: its controls can go with it (`h2/keys.4` -> `h3/keys.4`)
    const [from, to] = [bound.length === 1 ? bound[0] : 0, sorted.length === 1 ? sorted[0] : 0];
    if (from && to && from !== to && moveHub(p, from, to) !== p && (await confirmed(t("profile.hubsMove", { from: label(from), to: label(to) }), t("profile.hubsMoveOk")))) p = moveHub(p, from, to);
    // only what changes is saved
    onChange({ hubs: p.hubs, ...(p.controls !== draft.controls && { controls: p.controls }) });
  };
  return (
    <div className="field">
      <span className="label">{t("profile.hubs")}</span>
      <span className="seg">
        <button className={`tab${bound.length ? "" : " is-active"}`} aria-pressed={!bound.length} onClick={() => set([])}>
          {t("profile.hubsAll")}
        </button>
        {all.map((h) => (
          <button key={h} className={`tab${bound.includes(h) ? " is-active" : ""}`} aria-pressed={bound.includes(h)} onClick={() => set(bound.includes(h) ? bound.filter((x) => x !== h) : [...bound, h])}>
            {label(h)}
          </button>
        ))}
      </span>
      <p className="help">{t("profile.hubsHelp")}</p>
    </div>
  );
}

export function ProfilePanel({ view, onClose }: { view: EngineView; onClose: () => void }) {
  useLanguage();
  const profile = view.profile;
  const state = view.state;
  const [message, setMessage] = useState<string | null>(null);
  const { draft, type, commit } = useProfileDraft(profile, setMessage);
  const [apps, setApps] = useState("");
  const known = useApps(view.state?.foreground);
  const [issues, setIssues] = useState<{ control: string; message: string }[]>([]);
  useEffect(() => {
    if (profile?.id) api.checkProfile(profile.id).then(setIssues, () => setIssues([]));
  }, [profile?.id, profile]);
  useEffect(() => {
    setApps(profile?.apps.join(", ") ?? "");
  }, [profile?.id]);
  if (!profile || !draft || !state) return null;
  const isFallback = state.fallback === profile.id;
  return (
    <aside className="inspector sectioned side-panel">
      <PanelHead title={draft.name || profile.name} crumb={t("topbar.profileSettings")} icon="layers" onClose={onClose} />
      <section className="sec">
        <div className="field">
          <label htmlFor="profile-name" className="label">
            {t("profile.name")}
          </label>
          <input id="profile-name" className="input" value={draft.name} onChange={(e) => type({ name: e.target.value })} onBlur={() => commit()} />
        </div>
        <AppLinks
          apps={known}
          value={draft.apps}
          foreground={state.foreground}
          onChange={(next) => {
            setApps(next.join(", "));
            commit({ apps: next });
          }}
        />
        <details className="field">
          <summary className="label">{t("profile.appsAdvanced")}</summary>
          <input
            id="profile-apps"
            className="input mono"
            placeholder="obs64.exe, chrome.exe: YouTube"
            value={apps}
            onChange={(e) => {
              setApps(e.target.value);
              type({ apps: e.target.value.split(",").map((a) => a.trim()).filter(Boolean) });
            }}
            onBlur={() => commit()}
          />
          <p className="help">{t("profile.appsHelp")}</p>
        </details>
      </section>
      <section className="sec">
        <h3 className="sec-title">{t("profile.switching")}</h3>
        {/* only what belongs to this profile; the switches for every profile are in Settings > Profiles */}
        <label className="check">
          <input type="checkbox" checked={isFallback} disabled={isFallback} onChange={() => api.settings({ fallback: profile.id })} />
          {t("profile.fallback")}
        </label>
        {((view.hubs?.length ?? 1) > 1 || !!draft.hubs?.length) && <ProfileHubs draft={draft} hubs={view.hubs ?? [1]} label={view.hubLabel ?? String} onChange={commit} />}
        <p className="help">{t("profile.switchingWhere")}</p>
      </section>
      <section className="sec">
        <h3 className="sec-title">{t("profile.panel")}</h3>
        <select
          id="panel-content"
          aria-label={t("profile.panel")}
          className="input"
          value={draft.panel?.kind ?? "keys"}
          onChange={async (e) => {
            const kind = e.target.value;
            if (kind === "keys") return commit({ panel: undefined });
            if (kind === "clock") return commit({ panel: { kind: "clock" } });
            if (kind === "graph") return commit({ panel: { kind: "graph", metric: "cpu" } });
            const image = await pickImage().catch((err) => (setMessage(String(err)), null));
            if (image) commit({ panel: { kind: "picture", image } });
          }}
        >
          <option value="keys">{t("profile.panelKeys")}</option>
          <option value="picture">{t("profile.panelPicture")}</option>
          <option value="clock">{t("profile.panelClock")}</option>
          <option value="graph">{t("profile.panelGraph")}</option>
        </select>
        {draft.panel?.kind === "graph" && (
          <select className="input" aria-label={t("profile.panelGraph")} value={draft.panel.metric} onChange={(e) => commit({ panel: { kind: "graph", metric: e.target.value as Metric } })}>
            {METRICS.map((m) => (
              <option key={m} value={m}>
                {t(`metric.${m}`)}
              </option>
            ))}
          </select>
        )}
        {draft.panel?.kind === "picture" && (
          <button className="tool align-start" onClick={() => pickImage().then((image) => image && commit({ panel: { kind: "picture", image } }), (err) => setMessage(String(err)))}>
            <Icon name="image" />
            {t("look.changePicture")}
          </button>
        )}
        <p className="help">{t("profile.panelHelp")}</p>
      </section>
      {issues.length > 0 && (
        <section className="sec">
          <h3 className="sec-title">{t("profile.checkTitle")}</h3>
          {issues.map((i) => (
            <p key={`${i.control}${i.message}`} className="help">
              <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: "#f5c518", marginRight: 6 }} />
              <b>{controlLabel(i.control, draft.pages)}</b> {localizeError(i.message)}
            </p>
          ))}
          <p className="help">{t("profile.checkHelp")}</p>
        </section>
      )}
      <section className="sec">
        <h3 className="sec-title">{t("profile.manage")}</h3>
        <div className="btn-grid">
          <button className="tool" title={t("suggest.fillHelp")} onClick={() => api.profileFill(profile.id, view.state?.page ?? null)}>
            <Icon name="sparkles" />
            {t("suggest.fill")}
          </button>
          <button className="tool" onClick={() => api.createProfile(t("profile.copyName", { name: profile.name }), profile.id).then((p) => api.activate(p.id))}>
            <Icon name="copy" />
            {t("profile.duplicate")}
          </button>
          <button
            className="tool"
            onClick={async () => {
              const path = await save({
                defaultPath: `${profile.name}.hubdeck`,
                filters: [
                  { name: t("profile.fileTypePackage"), extensions: ["hubdeck"] },
                  { name: t("profile.fileTypeJson"), extensions: ["json"] },
                ],
              });
              if (path) api.exportProfile(profile.id, path).then(() => setMessage(t("profile.savedTo", { path })), (e) => setMessage(String(e)));
            }}
          >
            <Icon name="download" />
            {t("profile.export")}
          </button>
          <button
            className="tool"
            onClick={async () => {
              const path = await open({ multiple: false, filters: [{ name: t("profile.fileType"), extensions: ["hubdeck", "json", "mhz"] }] });
              if (typeof path === "string")
                api.importProfile(path).then(
                  async (p) => (await keepImported(p)) && (setMessage(movedNote(p.moved, p.pages) || null), api.activate(p.id)),
                  (e) => setMessage(String(e)),
                );
            }}
          >
            <Icon name="upload" />
            {t("profile.import")}
          </button>
          <button
            className="tool"
            title={t("profile.adaptHelp")}
            onClick={() =>
              api.adaptProfile(profile.id).then(
                (moved) => setMessage(movedNote(moved, profile.pages) || t("profile.adaptNothing")),
                (e) => setMessage(String(e)),
              )
            }
          >
            <Icon name="layout-grid" />
            {t("profile.adapt")}
          </button>
          <button
            className="tool danger"
            disabled={state.profiles.length <= 1}
            onClick={() => {
              void confirmed(t("profile.confirmDelete", { name: profile.name }), undefined, t("profile.deleteKept")).then((yes) => yes && api.deleteProfile(profile.id).catch((e) => setMessage(String(e))));
            }}
          >
            <Icon name="trash" />
            {t("profile.delete")}
          </button>
        </div>
        {message && <p className="help">{message}</p>}
      </section>
    </aside>
  );
}

/** Settings of the whole app: language, look, screens, profiles folder, backups, connections, updates, help, about. */
export type SettingsSection = "general" | "backups" | "updates" | "diagnostics" | "help";
/** Looks are in Look, connections and plugins in Services (owner, 2026-12-21, the new window). */
export const SETTINGS_SECTIONS: { id: SettingsSection; icon: string; label: Key }[] = [
  { id: "general", icon: "settings", label: "settings.general" },
  { id: "backups", icon: "archive", label: "settings.backups" },
  { id: "updates", icon: "download", label: "updates.title" },
  // check one module (owner, 2026-11-02, after a faders user's light stuck red)
  { id: "diagnostics", icon: "gauge", label: "diag.title" },
  { id: "help", icon: "info", label: "settings.help" },
];
