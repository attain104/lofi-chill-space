import { Copy, Eye, EyeOff, Lock, RotateCcw, Sparkles, Unlock, X } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { resolveDeskPropState } from '../engines/companionRigEngine';
import type {
  DeskPropSpec,
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigLayerVisibility,
  RigManifest,
  RigMotionType,
  RigParams,
  RigPoseId,
  RigRenderMode,
} from '../engines/companionRigTypes';
import { DEFAULT_LAYER_VISIBILITY, DEFAULT_RIG_PARAMS } from '../engines/companionRigTypes';
import { RIG_RENDER_MODE_OPTIONS } from '../engines/rig/externalModelProtocol';
import type { RigPerfSnapshot } from './CompanionRigCanvas';

interface RigDebugPanelProps {
  manifest?: RigManifest;
  packId?: string;
  availablePacks?: RigManifest[];
  onChangePack?: (packId: string) => void;
  pose: RigPoseId;
  expression: RigExpressionId;
  hairstyle: RigHairstyleId;
  glassesOn: boolean;
  lampLit: boolean;
  loadedHairstyles?: Set<RigHairstyleId>;
  loadedBodyPoses?: Set<RigPoseId>;
  deskPropStates?: Record<string, string>;
  unlockedPropIds?: ReadonlySet<string>;
  loadedPropIds?: ReadonlySet<string>;
  previewAllProps?: boolean;
  onTogglePreviewAllProps?: () => void;
  onInteractProp?: (prop: DeskPropSpec) => void;
  overrides: RigDebugOverrides;
  fps: number;
  perfMetrics?: RigPerfSnapshot | null;
  getLiveParams?: () => RigParams;
  onChangePose: (pose: RigPoseId) => void;
  onChangeExpression: (expr: RigExpressionId) => void;
  onChangeHairstyle: (hair: RigHairstyleId) => void;
  renderMode?: RigRenderMode;
  onChangeRenderMode?: (mode: RigRenderMode) => void;
  onToggleGlasses: () => void;
  onToggleLamp: () => void;
  onTriggerMotion: (motion: RigMotionType) => void;
  onUpdateOverrides: (next: RigDebugOverrides) => void;
  onClose: () => void;
}

const POSES: Array<{ id: RigPoseId; label: string }> = [
  { id: 'idle', label: '放松待机' },
  { id: 'focus', label: '专注写字' },
  { id: 'break', label: '休息捧茶' },
  { id: 'doze', label: '托腮打盹' },
];

const EXPRESSIONS: Array<{ id: RigExpressionId; label: string }> = [
  { id: 'calm', label: '温柔' },
  { id: 'happy', label: '弯眼笑' },
  { id: 'blush', label: '害羞' },
  { id: 'sleepy', label: '困倦' },
  { id: 'surprised', label: '微惊' },
  { id: 'cool', label: '冷淡' },
  { id: 'think', label: '思索' },
  { id: 'smirk', label: '轻笑' },
];

const HAIRSTYLES: Array<{ id: RigHairstyleId; label: string }> = [
  { id: 'bun', label: '经典丸子头' },
  { id: 'long', label: '披肩长发' },
];

const MOTIONS: Array<{ id: RigMotionType; label: string }> = [
  { id: 'nod', label: '点头' },
  { id: 'subtle_nod', label: '微颔首' },
  { id: 'tilt', label: '歪头' },
  { id: 'glance_away', label: '移开视线' },
  { id: 'adjust_glasses', label: '推眼镜' },
  { id: 'breeze', label: '微风' },
  { id: 'hop', label: '轻跳' },
];

const LAYER_META: Array<{ key: keyof RigLayerVisibility; label: string; z: number }> = [
  { key: 'hairFront', label: '前刘海 / 左右鬓角', z: 50 },
  { key: 'glasses', label: '金丝圆眼镜', z: 45 },
  { key: 'faceOverlay', label: '眼睑 / 嘴型贴片', z: 42 },
  { key: 'eyesPupils', label: '瞳孔视线层', z: 38 },
  { key: 'headBase', label: '无刘海头底', z: 35 },
  { key: 'body', label: '躯干与动作手', z: 25 },
  { key: 'hairBack', label: '后发 / 丸子头', z: 20 },
  { key: 'mugDesk', label: '桌面纯净茶杯', z: 16 },
  { key: 'lamp', label: '黄铜台灯 (亮/灭)', z: 15 },
  { key: 'roomDesk', label: '固定窗框书桌', z: 10 },
];

function ParamSlider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
}) {
  const pct = max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0;
  return (
    <label className="flex items-center gap-2 text-[11px] text-stone-200/90">
      <span className="w-[74px] shrink-0 text-stone-300">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="cs-range flex-1"
        style={{ '--val': `${pct.toFixed(1)}%` } as CSSProperties}
      />
      <span className="w-9 text-right font-mono text-[10px] text-amber-200/90 tabular-nums">
        {value.toFixed(2)}
      </span>
    </label>
  );
}

export function RigDebugPanel({
  manifest,
  packId,
  availablePacks,
  onChangePack,
  pose,
  expression,
  hairstyle,
  glassesOn,
  lampLit,
  loadedHairstyles,
  loadedBodyPoses,
  deskPropStates,
  unlockedPropIds,
  loadedPropIds,
  previewAllProps,
  onTogglePreviewAllProps,
  onInteractProp,
  overrides,
  fps,
  perfMetrics,
  getLiveParams,
  onChangePose,
  onChangeExpression,
  onChangeHairstyle,
  renderMode = 'classic',
  onChangeRenderMode,
  onToggleGlasses,
  onToggleLamp,
  onTriggerMotion,
  onUpdateOverrides,
  onClose,
}: RigDebugPanelProps) {
  const [copied, setCopied] = useState(false);

  const setParam = <K extends keyof RigParams>(key: K, value: RigParams[K]) => {
    onUpdateOverrides({
      ...overrides,
      enabled: true,
      params: { ...overrides.params, [key]: value },
    });
  };

  const toggleLayer = (key: keyof RigLayerVisibility) => {
    onUpdateOverrides({
      ...overrides,
      visibility: { ...overrides.visibility, [key]: !overrides.visibility[key] },
    });
  };

  const handleReset = () => {
    const defaultBlush = manifest?.behaviorProfile?.idleBlush ?? DEFAULT_RIG_PARAMS.blush;
    onUpdateOverrides({
      ...overrides,
      params: { ...DEFAULT_RIG_PARAMS, blush: defaultBlush },
      visibility: { ...DEFAULT_LAYER_VISIBILITY, glasses: glassesOn },
    });
  };

  const handleCopyJson = () => {
    const liveParams = getLiveParams ? getLiveParams() : overrides.params;
    const payload = JSON.stringify(
      {
        packId: manifest?.id ?? packId,
        renderMode,
        pose,
        expression,
        hairstyle,
        glassesOn,
        lampLit,
        manualMode: overrides.enabled,
        perfBaseline: perfMetrics ?? { fps },
        params: liveParams,
      },
      null,
      2,
    );
    void navigator.clipboard?.writeText(payload).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <aside
      data-theme="dusk"
      aria-label="Live2D-Style 2.5D 骨骼调参器"
      className="pointer-events-auto fixed top-16 right-4 bottom-4 z-40 w-[308px] flex flex-col rounded-2xl border border-amber-200/20 bg-stone-950/88 text-stone-100 shadow-2xl backdrop-blur-xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span className="text-xs font-semibold tracking-wide">Live2D-Style Rig Viewer</span>
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
            {fps} FPS
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleCopyJson}
            className="p-1 rounded hover:bg-hover text-stone-300 hover:text-amber-200"
            title="复制当前参数 JSON"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="p-1 rounded hover:bg-hover text-stone-300 hover:text-amber-200"
            title="重置全部参数"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-hover text-stone-300 hover:text-white"
            title="关闭调参面板"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {copied && (
        <div className="bg-amber-400/20 text-amber-200 text-[11px] text-center py-1">
          已复制 Rig 参数 JSON 到剪贴板
        </div>
      )}

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4">
        {/* Live 3-Way Character Model Renderer A/B/C Switcher */}
        {onChangeRenderMode && (
          <section className="rounded-xl border border-amber-200/15 bg-stone-900/75 px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold uppercase tracking-wider text-stone-300">
                人物模型渲染方案 (A/B 实机对比)
              </span>
              <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-200">
                {renderMode === 'webgl-mesh'
                  ? 'GL2 Mesh'
                  : renderMode === 'canvas-enhanced'
                    ? '2D 精修'
                    : '基线'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {RIG_RENDER_MODE_OPTIONS.map((opt) => {
                const active = opt.id === renderMode;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRenderMode(opt.id)}
                    title={opt.description}
                    className={`rounded-lg border px-1.5 py-1.5 text-center transition ${
                      active
                        ? 'bg-amber-400/25 border-amber-300/70 text-amber-100 font-medium'
                        : 'bg-ink/5 border-edge text-stone-300 hover:bg-hover'
                    }`}
                  >
                    <div className="text-[11px] leading-tight">{opt.shortLabel}</div>
                    <div className="mt-0.5 text-[9px] text-stone-400">{opt.badge}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] leading-relaxed text-stone-400">
              {RIG_RENDER_MODE_OPTIONS.find((opt) => opt.id === renderMode)?.description}
            </p>
          </section>
        )}

        {/* Live FPS, Draw Latency & VRAM/Heap Telemetry Baseline */}
        {perfMetrics && (
          <section className="rounded-xl border border-amber-200/15 bg-stone-900/75 px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold uppercase tracking-wider text-stone-400">
                性能与内存基线 (TELEMETRY)
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[9.5px] ${
                  perfMetrics.lowPower
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {perfMetrics.lowPower ? `省电 · 目标 ${perfMetrics.targetFps}fps` : `全效 · 目标 ${perfMetrics.targetFps}fps`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] tabular-nums">
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">帧绘制 avg/p95</div>
                <div className="text-stone-100">
                  {perfMetrics.drawMsAvg.toFixed(1)}/{perfMetrics.drawMsP95.toFixed(1)}ms
                </div>
              </div>
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">图层显存</div>
                <div className="text-stone-100">
                  {perfMetrics.estimatedVramMb.toFixed(1)} MB
                </div>
              </div>
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">JS 堆内存</div>
                <div className="text-stone-100">
                  {perfMetrics.jsHeapUsedMb !== null ? `${perfMetrics.jsHeapUsedMb} MB` : 'N/A'}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px] tabular-nums">
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">渲染后端</div>
                <div className="text-stone-100 truncate">
                  {perfMetrics.renderBackend === 'webgl2-mesh'
                    ? 'WebGL2'
                    : perfMetrics.renderBackend === 'webgl1-mesh'
                      ? 'WebGL1'
                      : perfMetrics.renderBackend === 'canvas-2d-enhanced'
                        ? '2D 精修'
                        : '2D 经典'}
                  {perfMetrics.fallbackActive && (
                    <span className="ml-1 text-amber-300">回退</span>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">网格顶点</div>
                <div className="text-stone-100">
                  {perfMetrics.meshVertices > 0 ? perfMetrics.meshVertices : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-stone-700/60 bg-stone-950/60 px-2 py-1">
                <div className="text-[9px] text-stone-400">DrawCalls</div>
                <div className="text-stone-100">
                  {perfMetrics.drawCalls > 0 ? `${perfMetrics.drawCalls} dc` : '—'}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[9.5px] text-stone-400 font-mono">
              <span>
                Bitmap {perfMetrics.bitmapCount} · Img {perfMetrics.fallbackImageCount}
              </span>
              {perfMetrics.jsHeapLimitMb !== null && (
                <span>堆上限 {Math.round(perfMetrics.jsHeapLimitMb)} MB</span>
              )}
            </div>
          </section>
        )}

        {/* Multi-theme Companion Pack Switcher (auto-shown once 2+ packs are registered) */}
        {availablePacks && availablePacks.length > 1 && onChangePack && (
          <section className="space-y-1.5">
            <h3 className="text-[11px] font-medium uppercase tracking-wider text-stone-400">
              陪伴主题 / 美术皮肤
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {availablePacks.map((pack) => {
                const active = pack.id === packId;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => onChangePack(pack.id)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] border transition text-left truncate ${
                      active
                        ? 'bg-amber-400/25 border-amber-300/60 text-amber-100 font-medium'
                        : 'bg-ink/5 border-white/10 text-stone-300 hover:bg-hover'
                    }`}
                    title={pack.label}
                  >
                    {pack.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Manual vs Autonomous mode */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateOverrides({ ...overrides, enabled: !overrides.enabled })}
            className={`px-2 py-1 rounded-lg text-[11px] border transition ${
              overrides.enabled
                ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                : 'bg-ink/5 border-white/10 text-stone-300'
            }`}
          >
            {overrides.enabled ? '手动滑块接管中' : '自动陪伴模式'}
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateOverrides({ ...overrides, mouseTracking: !overrides.mouseTracking })
            }
            className={`px-2 py-1 rounded-lg text-[11px] border transition ${
              overrides.mouseTracking
                ? 'bg-sky-400/20 border-sky-300/50 text-sky-100'
                : 'bg-ink/5 border-white/10 text-stone-400'
            }`}
          >
            鼠标追随
          </button>
          <button
            type="button"
            onClick={() => onUpdateOverrides({ ...overrides, autoBlink: !overrides.autoBlink })}
            className={`px-2 py-1 rounded-lg text-[11px] border transition ${
              overrides.autoBlink
                ? 'bg-sky-400/20 border-sky-300/50 text-sky-100'
                : 'bg-ink/5 border-white/10 text-stone-400'
            }`}
          >
            自动眨眼
          </button>
          <button
            type="button"
            onClick={() => onUpdateOverrides({ ...overrides, autoTalk: !overrides.autoTalk })}
            className={`px-2 py-1 rounded-lg text-[11px] border transition ${
              overrides.autoTalk
                ? 'bg-rose-400/25 border-rose-300/50 text-rose-100'
                : 'bg-ink/5 border-white/10 text-stone-400'
            }`}
          >
            口型测试
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateOverrides({
                ...overrides,
                enabled: overrides.showGuides ? overrides.enabled : true,
                showGuides: !overrides.showGuides,
              })
            }
            className={`px-2 py-1 rounded-lg text-[11px] border transition ${
              overrides.showGuides
                ? 'bg-violet-400/25 border-violet-300/50 text-violet-100'
                : 'bg-ink/5 border-white/10 text-stone-400'
            }`}
            title="在画布上叠加显示枢轴点、眼眶裁剪框与桌沿参考线"
          >
            辅助线
          </button>
        </div>

        {/* Modular Variants: Pose, Expression, Hairstyle, Accessories */}
        <section className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            动作姿态差分 (POSE)
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {POSES.map((p) => {
              const hasArt = !loadedBodyPoses || loadedBodyPoses.has(p.id);
              const poseLabel =
                p.id === 'focus' && manifest?.focusPoseLabel ? manifest.focusPoseLabel : p.label;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChangePose(p.id)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] border transition flex items-center justify-between ${
                    pose === p.id
                      ? 'bg-amber-400/25 border-amber-300/70 text-amber-100 font-medium'
                      : 'bg-ink/5 border-white/10 text-stone-300 hover:bg-hover'
                  }`}
                >
                  <span>{poseLabel}</span>
                  {!hasArt && (
                    <span className="text-[9px] px-1 rounded bg-ink/10 text-stone-400">
                      动态态
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            表情差分 (EXPRESSION) & 触发动作
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {EXPRESSIONS.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onChangeExpression(e.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] border transition ${
                  expression === e.id
                    ? 'bg-rose-400/25 border-rose-300/70 text-rose-100 font-medium'
                    : 'bg-ink/5 border-white/10 text-stone-300 hover:bg-hover'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {MOTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onTriggerMotion(m.id)}
                className="px-2 py-1 rounded-lg text-[11px] bg-ink/5 border border-white/10 text-stone-200 hover:bg-amber-400/20 hover:border-amber-300/50 transition"
              >
                {m.label}
              </button>
            ))}
          </div>
        </section>

        {/* Interactive Desk Props Preview & State Toggle */}
        {manifest?.deskProps && manifest.deskProps.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                桌面互动摆件 (DESK PROPS)
              </h3>
              {onTogglePreviewAllProps && (
                <button
                  type="button"
                  onClick={onTogglePreviewAllProps}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] border transition ${
                    previewAllProps
                      ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-100'
                      : 'bg-ink/5 border-white/10 text-stone-300 hover:bg-hover'
                  }`}
                  title="预览当前角色全部桌面摆件（忽略里程碑解锁限制）"
                >
                  {previewAllProps ? (
                    <Unlock className="w-2.5 h-2.5" />
                  ) : (
                    <Lock className="w-2.5 h-2.5" />
                  )}
                  {previewAllProps ? '全部预览中' : '预览全部'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {manifest.deskProps.map((prop) => {
                const isUnlocked = unlockedPropIds
                  ? unlockedPropIds.has(prop.id)
                  : !prop.unlockMilestoneId;
                const hasArt = !loadedPropIds || loadedPropIds.has(prop.id);
                const stateKey = resolveDeskPropState(prop, manifest.id, deskPropStates);
                const stateLabel = prop.stateLabels?.[stateKey];
                return (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => onInteractProp?.(prop)}
                    title={`${prop.label} · ${prop.description}${
                      prop.unlockMilestoneId ? ` (${prop.unlockMilestoneId})` : ''
                    }`}
                    className={`px-2 py-1.5 rounded-lg text-[11px] border transition flex items-center justify-between gap-1 text-left ${
                      isUnlocked
                        ? 'bg-ink/5 border-white/10 text-stone-200 hover:bg-amber-400/20 hover:border-amber-300/50'
                        : 'bg-ink/[0.02] border-white/5 text-stone-500 hover:bg-hover'
                    }`}
                  >
                    <span className="truncate">{prop.label}</span>
                    <span className="shrink-0 text-[9px] px-1 rounded bg-ink/10 text-stone-300">
                      {stateLabel ?? (!hasArt ? '待补图' : isUnlocked ? '互动' : prop.unlockMilestoneId)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            发型 / 配饰 / 灯光差分 (SWAP)
          </h3>
          {(() => {
            const packHairList = manifest
              ? (Object.values(manifest.hairstyles).filter(Boolean) as Array<{
                  id: RigHairstyleId;
                  label: string;
                }>)
              : HAIRSTYLES;
            if (packHairList.length <= 1) return null;
            return (
              <div className="grid grid-cols-2 gap-1.5">
                {packHairList.map((h) => {
                  const hasArt = !loadedHairstyles || loadedHairstyles.has(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      disabled={!hasArt}
                      onClick={() => onChangeHairstyle(h.id)}
                      title={hasArt ? h.label : '槽位已就绪，待放入对应发型图层'}
                      className={`px-2 py-1.5 rounded-lg text-[11px] border transition flex items-center justify-between ${
                        !hasArt
                          ? 'bg-ink/[0.02] border-white/5 text-stone-500 cursor-not-allowed'
                          : hairstyle === h.id
                            ? 'bg-amber-400/25 border-amber-300/70 text-amber-100 font-medium'
                            : 'bg-ink/5 border-white/10 text-stone-300 hover:bg-hover'
                      }`}
                    >
                      <span>{h.label}</span>
                      {!hasArt && (
                        <span className="text-[9px] px-1 rounded bg-ink/5 text-stone-500">
                          待补图
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })()}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleGlasses}
              className={`px-2 py-1.5 rounded-lg text-[11px] border transition ${
                glassesOn
                  ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-100'
                  : 'bg-ink/5 border-white/10 text-stone-300'
              }`}
            >
              {manifest?.glassesLabel ?? '金丝眼镜'}：{glassesOn ? '佩戴' : '摘下'}
            </button>
            <button
              type="button"
              onClick={onToggleLamp}
              className={`px-2 py-1.5 rounded-lg text-[11px] border transition ${
                lampLit
                  ? 'bg-amber-400/25 border-amber-300/60 text-amber-100'
                  : 'bg-ink/5 border-white/10 text-stone-300'
              }`}
            >
              {manifest?.lampLabel ?? '黄铜台灯'}：{lampLit ? '点亮' : '关闭'}
            </button>
          </div>
        </section>

        {/* Angle Sliders */}
        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            头・颜角度 (2.5D ANGLE)
          </h3>
          <ParamSlider
            label="脸 X (左右)"
            value={overrides.params.headX}
            min={-1}
            max={1}
            onChange={(v) => setParam('headX', v)}
          />
          <ParamSlider
            label="脸 Y (上下)"
            value={overrides.params.headY}
            min={-1}
            max={1}
            onChange={(v) => setParam('headY', v)}
          />
          <ParamSlider
            label="脸 Z (歪头)"
            value={overrides.params.headZ}
            min={-1}
            max={1}
            onChange={(v) => setParam('headZ', v)}
          />
        </section>

        {/* Face & Eye Sliders */}
        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            目・表情 (EYES & FACE)
          </h3>
          <ParamSlider
            label="眼睛开合"
            value={overrides.params.eyeOpenL}
            min={0}
            max={1}
            onChange={(v) =>
              onUpdateOverrides({
                ...overrides,
                enabled: true,
                autoBlink: false,
                params: { ...overrides.params, eyeOpenL: v, eyeOpenR: v },
              })
            }
          />
          <ParamSlider
            label="视线 X"
            value={overrides.params.gazeX}
            min={-1}
            max={1}
            onChange={(v) => setParam('gazeX', v)}
          />
          <ParamSlider
            label="视线 Y"
            value={overrides.params.gazeY}
            min={-1}
            max={1}
            onChange={(v) => setParam('gazeY', v)}
          />
          <ParamSlider
            label="口部开合"
            value={overrides.params.mouthOpen}
            min={0}
            max={1}
            onChange={(v) => setParam('mouthOpen', v)}
          />
          <ParamSlider
            label="脸颊腮红"
            value={overrides.params.blush}
            min={0}
            max={1}
            onChange={(v) => setParam('blush', v)}
          />
        </section>

        {/* Body & Physics Sliders */}
        <section className="space-y-1.5">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            体・物理 (BODY & PHYSICS)
          </h3>
          <ParamSlider
            label="体 X (重心)"
            value={overrides.params.bodyX}
            min={-1}
            max={1}
            onChange={(v) => setParam('bodyX', v)}
          />
          <ParamSlider
            label="体 Z (微倾)"
            value={overrides.params.bodyZ}
            min={-1}
            max={1}
            onChange={(v) => setParam('bodyZ', v)}
          />
          <ParamSlider
            label="呼吸幅度"
            value={overrides.params.breath}
            min={0}
            max={1}
            onChange={(v) =>
              onUpdateOverrides({
                ...overrides,
                enabled: true,
                autoBreath: false,
                params: { ...overrides.params, breath: v },
              })
            }
          />
          <ParamSlider
            label="发丝物理"
            value={overrides.params.hairPhysics}
            min={0}
            max={2}
            onChange={(v) => setParam('hairPhysics', v)}
          />
          <ParamSlider
            label="窗边微风"
            value={overrides.params.breeze}
            min={0}
            max={1}
            onChange={(v) => setParam('breeze', v)}
          />
        </section>

        {/* Layer Inspector */}
        <section className="space-y-1">
          <h3 className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
            部件图层检视 (PARTS LAYERS)
          </h3>
          {LAYER_META.map((layer) => {
            const on = overrides.visibility[layer.key];
            const dynamicLabel =
              layer.key === 'glasses' && manifest?.glassesLabel
                ? manifest.glassesLabel
                : layer.key === 'lamp' && manifest?.lampLabel
                  ? `${manifest.lampLabel} (亮/灭)`
                  : layer.key === 'hairBack' && manifest && !manifest.hairstyles.long
                    ? `后发 / ${manifest.hairstyles.bun.label}`
                    : layer.label;
            return (
              <button
                key={layer.key}
                type="button"
                onClick={() => toggleLayer(layer.key)}
                className={`w-full flex items-center justify-between px-2 py-1 rounded-lg text-[11px] transition ${
                  on ? 'bg-ink/5 text-stone-200 hover:bg-hover' : 'text-stone-500 hover:bg-hover'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {on ? (
                    <Eye className="w-3 h-3 text-amber-300" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-stone-500" />
                  )}
                  {dynamicLabel}
                </span>
                <span className="font-mono text-[10px] text-stone-400">Z={layer.z}</span>
              </button>
            );
          })}
        </section>
      </div>
    </aside>
  );
}

export default RigDebugPanel;
