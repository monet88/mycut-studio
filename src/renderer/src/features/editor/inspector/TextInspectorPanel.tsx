import { useEffect, useState } from "react";
import type {
  EvaluatedClipProperties,
  KeyframeNumericProperty,
} from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";
import type { ApiClient } from "../../../api/client";
import type { Locale } from "../../../i18n";
import { tEditor } from "../../../i18n/namespaces/editor";
import { ScrubSlider } from "./InspectorControls";
import {
  ANIMATION_COMBO_PRESETS,
  ANIMATION_IN_PRESETS,
  ANIMATION_OUT_PRESETS,
  applyNumericPropertyChange,
  BUNDLED_FONT_VARIANTS,
  CAPTION_TEMPLATES,
  TEXT_BACKGROUND_SHAPES,
} from "./keyframeHelpers";

type TextTab = "text" | "captions" | "animation" | "tracking";
type TextSubTab = "basic" | "effects";
type CaptionSubTab = "words" | "templates";

export interface TextInspectorPanelProps {
  api: ApiClient;
  clip: OverlayClip;
  evaluated: EvaluatedClipProperties;
  localTimeSec: number;
  locale: Locale;
  onUpdateClip: (clipId: string, updater: (prev: OverlayClip) => OverlayClip) => void;
  onUpdateAllCaptions: (updater: (prev: OverlayClip) => OverlayClip) => void;
}

export function TextInspectorPanel({
  api,
  clip,
  evaluated,
  localTimeSec,
  locale,
  onUpdateClip,
  onUpdateAllCaptions,
}: TextInspectorPanelProps) {
  const isCaption = Boolean(clip.isCaption);
  const [tab, setTab] = useState<TextTab>(isCaption ? "captions" : "text");
  const [textSubTab, setTextSubTab] = useState<TextSubTab>("basic");
  const [captionSubTab, setCaptionSubTab] = useState<CaptionSubTab>("words");
  const [applyAllCaptions, setApplyAllCaptions] = useState(false);
  const [fontFavorites, setFontFavorites] = useState<string[]>([]);

  useEffect(() => {
    setTab(isCaption ? "captions" : "text");
  }, [clip.id, isCaption]);

  useEffect(() => {
    let active = true;
    void api
      .getFontFavorites?.()
      .then((res) => {
        if (!active) return;
        const favs = Array.isArray(res?.favorites) ? res.favorites : [];
        setFontFavorites(favs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api]);

  const clipId = clip.id ?? "";
  const applyStyleUpdate = (updater: (prev: OverlayClip) => OverlayClip) => {
    if (!clipId) return;
    if (isCaption && applyAllCaptions) {
      onUpdateAllCaptions(updater);
    } else {
      onUpdateClip(clipId, updater);
    }
  };

  const setProp = (prop: KeyframeNumericProperty, val: number) => {
    applyStyleUpdate((prev) => applyNumericPropertyChange(prev, prop, val, localTimeSec));
  };

  const currentFontId = `${clip.fontFamily || "Montserrat"}:${Number(clip.fontWeight) || 400}`;
  const isCurrentFav = fontFavorites.includes(clip.fontFamily || "Montserrat");

  const handleToggleFontFavorite = () => {
    const family = clip.fontFamily || "Montserrat";
    const next = isCurrentFav
      ? fontFavorites.filter((f) => f !== family)
      : [...fontFavorites, family];
    setFontFavorites(next);
    void api.saveFontFavorites?.(next).catch(() => {});
  };

  const words = Array.isArray(clip.words) ? clip.words : [];
  const animIn = (clip.animationIn ?? {}) as { id?: string; duration?: number };
  const animOut = (clip.animationOut ?? {}) as { id?: string; duration?: number };
  const animCombo = (clip.animationCombo ?? {}) as { id?: string; duration?: number };

  return (
    <div className="ei-root" data-testid={isCaption ? "inspector-caption" : "inspector-text"}>
      <div className="ei-header">
        <h2 className="ei-title">
          {tEditor(isCaption ? "editor.inspector.tab.captions" : "editor.inspector.tab.text", undefined, locale)}
        </h2>
      </div>

      <div className="ei-tabs" role="tablist">
        {isCaption ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "captions"}
            data-testid="inspector-tab-captions"
            className={`ei-tab-btn${tab === "captions" ? " ei-active" : ""}`}
            onClick={() => setTab("captions")}
          >
            {tEditor("editor.inspector.tab.captions", undefined, locale)}
          </button>
        ) : null}
        <button
          type="button"
          role="tab"
          aria-selected={tab === "text"}
          data-testid="inspector-tab-text"
          className={`ei-tab-btn${tab === "text" ? " ei-active" : ""}`}
          onClick={() => setTab("text")}
        >
          {tEditor("editor.inspector.tab.text", undefined, locale)}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "animation"}
          data-testid="inspector-tab-animation"
          className={`ei-tab-btn${tab === "animation" ? " ei-active" : ""}`}
          onClick={() => setTab("animation")}
        >
          {tEditor("editor.inspector.tab.animation", undefined, locale)}
        </button>
        {!isCaption ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "tracking"}
            data-testid="inspector-tab-tracking"
            className={`ei-tab-btn${tab === "tracking" ? " ei-active" : ""}`}
            onClick={() => setTab("tracking")}
          >
            {tEditor("editor.inspector.tab.tracking", undefined, locale)}
          </button>
        ) : null}
      </div>

      {isCaption ? (
        <label className="ei-row-inline">
          <span className="ei-field-label">{tEditor("editor.inspector.captionsApplyAll", undefined, locale)}</span>
          <input
            type="checkbox"
            data-testid="inspector-captions-apply-all"
            checked={applyAllCaptions}
            onChange={(e) => setApplyAllCaptions(e.target.checked)}
          />
        </label>
      ) : null}

      {tab === "captions" && isCaption ? (
        <>
          <div className="ei-subtabs">
            <button
              type="button"
              data-testid="inspector-caption-subtab-words"
              className={`ei-subtab-btn${captionSubTab === "words" ? " ei-active" : ""}`}
              onClick={() => setCaptionSubTab("words")}
            >
              {tEditor("editor.inspector.captionWords", undefined, locale)}
            </button>
            <button
              type="button"
              data-testid="inspector-caption-subtab-templates"
              className={`ei-subtab-btn${captionSubTab === "templates" ? " ei-active" : ""}`}
              onClick={() => setCaptionSubTab("templates")}
            >
              {tEditor("editor.inspector.tab.templates", undefined, locale)}
            </button>
          </div>

          {captionSubTab === "words" ? (
            <div className="ei-section" data-testid="inspector-caption-words">
              {words.map((w, idx) => (
                <div key={idx} className="ei-word-row">
                  <input
                    type="text"
                    className="ei-input"
                    data-testid={`inspector-caption-word-${idx}`}
                    value={w.word ?? ""}
                    onChange={(e) => {
                      const nextWords = words.map((item, i) =>
                        i === idx ? { ...item, word: e.target.value } : item,
                      );
                      onUpdateClip(clipId, (prev) => ({
                        ...prev,
                        words: nextWords,
                        textContent: nextWords.map((item) => item.word ?? "").join(" ").trim(),
                      }));
                    }}
                  />
                  <input
                    type="number"
                    className="ei-num-input"
                    step={0.1}
                    value={w.start ?? 0}
                    onChange={(e) => {
                      const nextWords = words.map((item, i) =>
                        i === idx ? { ...item, start: Number(e.target.value) } : item,
                      );
                      onUpdateClip(clipId, (prev) => ({ ...prev, words: nextWords }));
                    }}
                  />
                  <input
                    type="number"
                    className="ei-num-input"
                    step={0.1}
                    value={w.end ?? 0}
                    onChange={(e) => {
                      const nextWords = words.map((item, i) =>
                        i === idx ? { ...item, end: Number(e.target.value) } : item,
                      );
                      onUpdateClip(clipId, (prev) => ({ ...prev, words: nextWords }));
                    }}
                  />
                  <button
                    type="button"
                    className="ei-btn"
                    aria-label={tEditor("editor.inspector.captionDeleteWord", undefined, locale)}
                    onClick={() => {
                      const nextWords = words.filter((_, i) => i !== idx);
                      const textContent = nextWords.map((item) => item.word ?? "").join(" ").trim();
                      onUpdateClip(clipId, (prev) => ({ ...prev, words: nextWords, textContent }));
                    }}
                  >
                    {"×"}
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="ei-btn"
                data-testid="inspector-caption-add-word"
                onClick={() =>
                  onUpdateClip(clipId, (prev) => {
                    const nextWords = [...(prev.words ?? []), { word: "word", start: 0, end: 0.5 }];
                    const textContent = nextWords.map((item) => item.word ?? "").join(" ").trim();
                    return { ...prev, words: nextWords, textContent };
                  })
                }
              >
                {tEditor("editor.inspector.captionAddWord", undefined, locale)}
              </button>
            </div>
          ) : (
            <div className="ei-section" data-testid="inspector-caption-templates">
              <div className="ei-chip-grid">
                {CAPTION_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    data-testid={`inspector-caption-tpl-${tpl.id}`}
                    className={`ei-btn${clip.captionTemplate === tpl.id ? " ei-active" : ""}`}
                    onClick={() =>
                      applyStyleUpdate((prev) => ({
                        ...prev,
                        captionTemplate: tpl.id,
                        textColor: tpl.textColor,
                        textBgColor: "textBgColor" in tpl ? tpl.textBgColor : undefined,
                        textBgOpacity: "textBgOpacity" in tpl ? tpl.textBgOpacity : 0,
                        textStrokeColor: "textStrokeColor" in tpl ? tpl.textStrokeColor : undefined,
                        textStrokeWidth: "textStrokeWidth" in tpl ? tpl.textStrokeWidth : 0,
                      }))
                    }
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {tab === "text" ? (
        <>
          <div className="ei-subtabs">
            <button
              type="button"
              data-testid="inspector-text-subtab-basic"
              className={`ei-subtab-btn${textSubTab === "basic" ? " ei-active" : ""}`}
              onClick={() => setTextSubTab("basic")}
            >
              {tEditor("editor.inspector.tab.basic", undefined, locale)}
            </button>
            <button
              type="button"
              data-testid="inspector-text-subtab-effects"
              className={`ei-subtab-btn${textSubTab === "effects" ? " ei-active" : ""}`}
              onClick={() => setTextSubTab("effects")}
            >
              {tEditor("editor.inspector.tab.effects", undefined, locale)}
            </button>
          </div>

          {textSubTab === "basic" ? (
            <div className="ei-section" data-testid="inspector-text-basic">
              <textarea
                className="ei-textarea"
                data-testid="inspector-text-content"
                aria-label={tEditor("editor.inspector.textContent", undefined, locale)}
                value={clip.textContent ?? ""}
                onChange={(e) =>
                  onUpdateClip(clipId, (prev) => ({ ...prev, textContent: e.target.value }))
                }
              />

              <div className="ei-row-inline">
                <select
                  className="ei-select"
                  data-testid="inspector-font-select"
                  aria-label={tEditor("editor.inspector.fontFamily", undefined, locale)}
                  value={currentFontId}
                  onChange={(e) => {
                    const variant = BUNDLED_FONT_VARIANTS.find((v) => v.id === e.target.value);
                    if (!variant) return;
                    applyStyleUpdate((prev) => ({
                      ...prev,
                      fontFamily: variant.family,
                      fontWeight: variant.weight,
                    }));
                  }}
                >
                  {BUNDLED_FONT_VARIANTS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {fontFavorites.includes(v.family) ? `★ ${v.label}` : v.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`ei-btn${isCurrentFav ? " ei-active" : ""}`}
                  data-testid="inspector-font-favorite-btn"
                  aria-label={tEditor("editor.inspector.fontFavorite", undefined, locale)}
                  onClick={handleToggleFontFavorite}
                >
                  {isCurrentFav ? "★" : "☆"}
                </button>
              </div>

              <ScrubSlider
                label={tEditor("editor.inspector.fontSize", undefined, locale)}
                value={evaluated.fontSize}
                min={8}
                max={240}
                step={1}
                testId="inspector-font-size"
                locale={locale}
                clip={clip}
                kfProp="fontSize"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("fontSize", v)}
                onUpdateClip={onUpdateClip}
              />

              <div className="ei-chip-grid">
                <button
                  type="button"
                  data-testid="inspector-text-bold"
                  className={`ei-btn${Number(clip.fontWeight) >= 700 || clip.fontWeight === "bold" ? " ei-active" : ""}`}
                  onClick={() =>
                    applyStyleUpdate((prev) => ({
                      ...prev,
                      fontWeight: Number(prev.fontWeight) >= 700 || prev.fontWeight === "bold" ? 400 : 700,
                    }))
                  }
                >
                  {tEditor("editor.inspector.bold", undefined, locale)}
                </button>
                <button
                  type="button"
                  data-testid="inspector-text-italic"
                  className={`ei-btn${clip.fontStyle === "italic" ? " ei-active" : ""}`}
                  onClick={() =>
                    applyStyleUpdate((prev) => ({
                      ...prev,
                      fontStyle: prev.fontStyle === "italic" ? "normal" : "italic",
                    }))
                  }
                >
                  {tEditor("editor.inspector.italic", undefined, locale)}
                </button>
                <button
                  type="button"
                  data-testid="inspector-text-underline"
                  className={`ei-btn${clip.underline ? " ei-active" : ""}`}
                  onClick={() =>
                    applyStyleUpdate((prev) => ({ ...prev, underline: !prev.underline }))
                  }
                >
                  {tEditor("editor.inspector.underline", undefined, locale)}
                </button>
              </div>

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textCase", undefined, locale)}</span>
                <select
                  className="ei-select"
                  data-testid="inspector-text-case"
                  aria-label={tEditor("editor.inspector.textCase", undefined, locale)}
                  value={String((clip as Record<string, unknown>).textCase ?? "none")}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textCase: e.target.value }))
                  }
                >
                  <option value="none">{tEditor("editor.inspector.textCase.none", undefined, locale)}</option>
                  <option value="uppercase">{tEditor("editor.inspector.textCase.uppercase", undefined, locale)}</option>
                  <option value="lowercase">{tEditor("editor.inspector.textCase.lowercase", undefined, locale)}</option>
                  <option value="capitalize">{tEditor("editor.inspector.textCase.capitalize", undefined, locale)}</option>
                </select>
              </div>

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textColor", undefined, locale)}</span>
                <input
                  type="color"
                  data-testid="inspector-text-color"
                  aria-label={tEditor("editor.inspector.textColor", undefined, locale)}
                  value={clip.textColor || "#ffffff"}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textColor: e.target.value }))
                  }
                />
              </div>

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textAlign", undefined, locale)}</span>
                <div className="ei-chip-grid">
                  {(["left", "center", "right"] as const).map((align) => (
                    <button
                      key={align}
                      type="button"
                      data-testid={`inspector-text-align-${align}`}
                      className={`ei-btn${(clip.textAlign || "center") === align ? " ei-active" : ""}`}
                      onClick={() => applyStyleUpdate((prev) => ({ ...prev, textAlign: align }))}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>

              <ScrubSlider
                label={tEditor("editor.inspector.letterSpacing", undefined, locale)}
                value={evaluated.letterSpacing}
                min={-10}
                max={40}
                step={0.5}
                testId="inspector-letter-spacing"
                locale={locale}
                clip={clip}
                kfProp="letterSpacing"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("letterSpacing", v)}
                onUpdateClip={onUpdateClip}
              />
              <ScrubSlider
                label={tEditor("editor.inspector.lineHeight", undefined, locale)}
                value={evaluated.lineHeight}
                min={0.5}
                max={3}
                step={0.05}
                testId="inspector-line-height"
                locale={locale}
                clip={clip}
                kfProp="lineHeight"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("lineHeight", v)}
                onUpdateClip={onUpdateClip}
              />

              <label className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textCurveEnabled", undefined, locale)}</span>
                <input
                  type="checkbox"
                  data-testid="inspector-text-curve-enabled"
                  checked={Boolean(clip.textCurveEnabled)}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textCurveEnabled: e.target.checked }))
                  }
                />
              </label>
              <ScrubSlider
                label={tEditor("editor.inspector.textCurve", undefined, locale)}
                value={evaluated.textCurve}
                min={-180}
                max={180}
                step={1}
                testId="inspector-text-curve"
                locale={locale}
                clip={clip}
                kfProp="textCurve"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("textCurve", v)}
                onUpdateClip={onUpdateClip}
              />
            </div>
          ) : (
            <div className="ei-section" data-testid="inspector-text-effects">
              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textStrokeColor", undefined, locale)}</span>
                <input
                  type="color"
                  data-testid="inspector-text-stroke-color"
                  value={clip.textStrokeColor || "#000000"}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textStrokeColor: e.target.value }))
                  }
                />
              </div>
              <ScrubSlider
                label={tEditor("editor.inspector.textStrokeWidth", undefined, locale)}
                value={evaluated.textStrokeWidth}
                min={0}
                max={20}
                step={0.5}
                testId="inspector-text-stroke-width"
                locale={locale}
                clip={clip}
                kfProp="textStrokeWidth"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("textStrokeWidth", v)}
                onUpdateClip={onUpdateClip}
              />

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textShadowColor", undefined, locale)}</span>
                <input
                  type="color"
                  data-testid="inspector-text-shadow-color"
                  value={String((clip as Record<string, unknown>).textShadowColor ?? "#000000")}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textShadowColor: e.target.value }))
                  }
                />
              </div>
              <ScrubSlider
                label={tEditor("editor.inspector.textShadowBlur", undefined, locale)}
                value={Number((clip as Record<string, unknown>).textShadowBlur ?? 0)}
                min={0}
                max={30}
                step={1}
                testId="inspector-text-shadow-blur"
                locale={locale}
                onChange={(v) => applyStyleUpdate((prev) => ({ ...prev, textShadowBlur: v }))}
              />

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textGlowColor", undefined, locale)}</span>
                <input
                  type="color"
                  data-testid="inspector-text-glow-color"
                  value={String((clip as Record<string, unknown>).textGlowColor ?? "#ffffff")}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textGlowColor: e.target.value }))
                  }
                />
              </div>
              <ScrubSlider
                label={tEditor("editor.inspector.textGlowIntensity", undefined, locale)}
                value={Number((clip as Record<string, unknown>).textGlowIntensity ?? 0)}
                min={0}
                max={100}
                step={1}
                testId="inspector-text-glow-intensity"
                locale={locale}
                onChange={(v) => applyStyleUpdate((prev) => ({ ...prev, textGlowIntensity: v }))}
              />

              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textBgShape", undefined, locale)}</span>
                <select
                  className="ei-select"
                  data-testid="inspector-text-bg-shape"
                  value={String((clip as Record<string, unknown>).textBgShape ?? "rect")}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textBgShape: e.target.value }))
                  }
                >
                  {TEXT_BACKGROUND_SHAPES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ei-row-inline">
                <span className="ei-field-label">{tEditor("editor.inspector.textBgColor", undefined, locale)}</span>
                <input
                  type="color"
                  data-testid="inspector-text-bg-color"
                  value={clip.textBgColor || "#000000"}
                  onChange={(e) =>
                    applyStyleUpdate((prev) => ({ ...prev, textBgColor: e.target.value }))
                  }
                />
              </div>
              <ScrubSlider
                label={tEditor("editor.inspector.textBgOpacity", undefined, locale)}
                value={evaluated.textBgOpacity}
                min={0}
                max={1}
                step={0.05}
                testId="inspector-text-bg-opacity"
                locale={locale}
                clip={clip}
                kfProp="textBgOpacity"
                localTimeSec={localTimeSec}
                onChange={(v) => setProp("textBgOpacity", v)}
                onUpdateClip={onUpdateClip}
              />
            </div>
          )}
        </>
      ) : null}

      {tab === "animation" ? (
        <div className="ei-section" data-testid="inspector-text-animation">
          {(
            [
              ["animationIn", "editor.inspector.animIn", ANIMATION_IN_PRESETS, animIn],
              ["animationOut", "editor.inspector.animOut", ANIMATION_OUT_PRESETS, animOut],
              ["animationCombo", "editor.inspector.animCombo", ANIMATION_COMBO_PRESETS, animCombo],
            ] as const
          ).map(([field, labelKey, presets, current]) => (
            <div key={field} className="ei-row-inline">
              <span className="ei-field-label">{tEditor(labelKey, undefined, locale)}</span>
              <select
                className="ei-select"
                value={current.id || "none"}
                onChange={(e) =>
                  applyStyleUpdate((prev) => ({
                    ...prev,
                    [field]: { id: e.target.value, duration: current.duration ?? 0.5 },
                  }))
                }
              >
                {presets.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      ) : null}

      {tab === "tracking" && !isCaption ? (
        <div className="ei-section" data-testid="inspector-text-tracking">
          <label className="ei-row-inline">
            <span className="ei-field-label">{tEditor("editor.inspector.trackingEnabled", undefined, locale)}</span>
            <input
              type="checkbox"
              data-testid="inspector-tracking-enabled"
              checked={Boolean((clip as Record<string, unknown>).trackingEnabled)}
              onChange={(e) =>
                onUpdateClip(clipId, (prev) => ({ ...prev, trackingEnabled: e.target.checked }))
              }
            />
          </label>
          <div className="ei-row-inline">
            <span className="ei-field-label">{tEditor("editor.inspector.trackingTarget", undefined, locale)}</span>
            <input
              type="text"
              className="ei-input"
              data-testid="inspector-tracking-target"
              value={String((clip as Record<string, unknown>).trackingTarget ?? "")}
              onChange={(e) =>
                onUpdateClip(clipId, (prev) => ({ ...prev, trackingTarget: e.target.value }))
              }
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
