import { api, edgeOn, type EngineView, type HubEdge, type Profile, themeTitle, withEdgeOn } from "../../engine";
import { type Key, t, useLanguage } from "../../i18n";
import { useEffect, useState } from "react";
import { useProfileDraft } from "./profiles";
import { ScopeTag } from "./parts";
import { EffectFields } from "./effects";

/**
 * This profile's lights: the edge as every profile's, one colour or its own effect (owner's pick 3a, 2026-10-16). A
 * section of Look > Lights and screens, under what every profile shares. With several hubs, a hub may have an edge of
 * its own (`hubEdges`); every other hub shows the profile's edge, which the first hub the profile switches (hub 1 for
 * every hub) edits.
 */
export function EdgeSettings({ view }: { view: EngineView }) {
  useLanguage();
  const profile = view.profile;
  const [message, setMessage] = useState<string | null>(null);
  // his own edge colour is the more particular setting: the preset's colours leave the edge, not the
  // controls (owner's "1 a", 2026-10-30)
  const { draft, type, commit } = useProfileDraft(profile, setMessage, (next, before) => {
    if ((next.edge === before.edge && JSON.stringify(next.hubEdges ?? {}) === JSON.stringify(before.hubEdges ?? {})) || !next.effects?.lights) return next;
    const to = (next.effects.lightsTo ?? ["edge", "controls"]).filter((p) => p !== "edge");
    return { ...next, effects: { ...next.effects, lights: to.length ? next.effects.lights : undefined, lightsTo: to.length ? to : undefined } };
  });
  // the style every profile follows, named in the first choice (owner's pick 2a, 2026-10-16: a
  // profile color that did nothing under Rainbow was confusing; one choice that works at once)
  const [style, setStyle] = useState<string | null>(null);
  useEffect(() => {
    api.lights().then((l) => setStyle(l.style), () => setStyle(null));
  }, []);
  if (!profile || !draft) return null;
  // the scene's colours are on the edge: they win over the style every profile shares
  const sceneEdge = draft.effects?.lights && (!draft.effects.lightsTo || draft.effects.lightsTo.includes("edge")) ? draft.effects.theme : undefined;
  const hub = view.hub ?? 1;
  const several = (view.hubs?.length ?? 0) > 1;
  const label = view.hubLabel ?? String;
  // the hub whose edge is the profile's own: the first it switches
  const home = draft.hubs?.length ? Math.min(...draft.hubs) : 1;
  const own = !!draft.hubEdges?.[hub];
  const cur = edgeOn(draft, hub);
  // only what changes is saved: this hub's own edge, or the profile's
  const edgeChange = (e: HubEdge | null, mine = own): Partial<Profile> => {
    const next = withEdgeOn(draft, hub, mine, e);
    return mine ? { hubEdges: next.hubEdges } : { edge: next.edge, edgeEffect: next.edgeEffect, edgeSpeed: next.edgeSpeed };
  };
  const set = (e: HubEdge) => commit(edgeChange(e));
  const mode = !cur.edge ? "follow" : cur.edgeEffect ? "effect" : "color";
  const styleName = style === "rainbow" ? t("lights.rainbow") : style === "color" ? t("lights.oneColor") : style === "profile" ? t("lights.profileColor") : style === "off" ? t("lights.off") : "";
  const pick = (next: "follow" | "color" | "effect") => {
    if (next === "follow") set({});
    else if (next === "color") set({ edge: cur.edge ?? draft.color ?? "#8b7cf6" });
    else set({ edge: cur.edge ?? draft.color ?? "#8b7cf6", edgeEffect: cur.edgeEffect ?? "breathing", edgeSpeed: cur.edgeSpeed ?? 50 });
  };
  return (
      <section className="sec edge-panel" id="look-edge">
        <div className="row between">
          <h3 className="sec-title">{t("profile.edgeTitle")}</h3>
          <ScopeTag only={several ? `${draft.name} · ${t("hubs.title")} ${label(hub)}` : draft.name} />
        </div>
        {several && (hub !== home || own) && (
          <label className="check">
            <input type="checkbox" checked={own} onChange={(e) => commit(edgeChange(e.target.checked ? { ...cur } : null, true))} />
            {t("edge.ownHub", { hub: label(hub) })}
          </label>
        )}
        {several && !own && <p className="help">{hub === home ? t("edge.sharedHelp") : t("edge.followsHub", { hub: label(home) })}</p>}
        <div className="seg full edge-modes" role="radiogroup" aria-label={t("profile.edgeTitle")}>
          {(["follow", "color", "effect"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} className={`tab${mode === m ? " is-active" : ""}`} onClick={() => pick(m)}>
              {t(`edge.mode.${m}` as Key)}
            </button>
          ))}
        </div>
        {mode === "follow" && (
          <>
            <p className="help">{sceneEdge ? t("edge.scene", { name: themeTitle(sceneEdge) }) : styleName ? t("edge.followStyle", { style: styleName }) : t("edge.followHelp")}</p>
            {style === "profile" && !sceneEdge && (
              <div className="row between">
                <span className="label">{t("profile.color")}</span>
                <label className="color">
                  <input type="color" value={draft.color ?? "#8b7cf6"} aria-label={t("profile.color")} onChange={(e) => type({ color: e.target.value })} onBlur={() => commit()} />
                </label>
              </div>
            )}
          </>
        )}
        {mode !== "follow" && cur.edge && (
          <div className="row between">
            <span className="label">{t("look.color")}</span>
            <label className="color">
              <input type="color" value={cur.edge} aria-label={t("look.color")} onChange={(e) => type(edgeChange({ ...cur, edge: e.target.value }))} onBlur={() => commit()} />
              <span className="mono">{cur.edge.toUpperCase()}</span>
            </label>
          </div>
        )}
        {mode === "effect" && <EffectFields idPrefix="edge" effect={cur.edgeEffect} speed={cur.edgeSpeed} onChange={(edgeEffect, edgeSpeed) => set({ ...cur, edgeEffect: edgeEffect ?? "breathing", edgeSpeed })} />}
        {message && <p className="help warn">{message}</p>}
      </section>
  );
}
