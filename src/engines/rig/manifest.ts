import type { BuiltinBackgroundId, CompanionPackId } from '../../types';
import type {
  DeskPropSpec,
  RigBehaviorProfile,
  RigDebugOverrides,
  RigExpressionId,
  RigHairstyleId,
  RigManifest,
  RigMotionEnvelope,
  RigPoseId,
  RigRenderMode,
} from '../companionRigTypes';
import { RIG_LAYER_BOUNDS } from './layerBounds';

export const DEFAULT_WARM_BEHAVIOR_PROFILE: RigBehaviorProfile = {
  archetype: 'warm',
  idleBlush: 0.14,
  speakingBlush: 0.34,
  happyBlush: 0.48,
  blushMax: 1.0,
  reactionBlushScale: 0.5,
  allowHop: true,
  pointerHeadScale: 1.0,
  pointerTiltScale: 1.0,
  idleTiltScale: 1.0,
  musicSwayScale: 1.0,
  defaultChatExpression: 'blush',
  defaultReplyExpression: 'happy',
  defaultBreakExpression: 'happy',
  defaultOpenChatMotion: 'nod',
  defaultReplyMotion: 'nod',
  defaultCheerMotion: 'hop',
};

export const ERI_COOL_BEHAVIOR_PROFILE: RigBehaviorProfile = {
  archetype: 'cool-rational',
  idleBlush: 0,
  speakingBlush: 0,
  happyBlush: 0.12,
  blushMax: 0.25,
  reactionBlushScale: 0,
  allowHop: false,
  pointerHeadScale: 0.56,
  pointerTiltScale: 0.36,
  idleTiltScale: 0.32,
  musicSwayScale: 0.24,
  defaultChatExpression: 'cool',
  defaultReplyExpression: 'smirk',
  defaultBreakExpression: 'calm',
  defaultOpenChatMotion: 'subtle_nod',
  defaultReplyMotion: 'subtle_nod',
  defaultCheerMotion: 'subtle_nod',
};

export const DEFAULT_RIG_MOTION_ENVELOPE: RigMotionEnvelope = {
  maxHeadShiftX: 5.5,
  maxHeadShiftY: 4.8,
  headPitchUpScale: 0.55,
  maxHeadRotRad: 0.095,
  maxHeadSkewX: 0.018,
  maxBodyShiftX: 4.0,
  maxBodyRotRad: 0.022,
  dozeHandHeadFollowX: 0,
  dozeHandHeadFollowY: 0,
  dozeHandPivot: { x: 595, y: 353 },
};

/**
 * Anatomically measured safe bone envelope for Eri:
 * - head-base jaw tip terminates at (671, 334); body-* neck stub rises cleanly to y=295
 *   (hard chin outline softened in v0.8.0) and crisp shirt collar starts at y=328 (x=628..720).
 * - Keeping upward pitch damped (headPitchUpScale=0.22), lateral shift <= 3.6px, roll <= 0.072 rad,
 *   and composite jaw displacement bounded prevents collar gaps at every extreme angle.
 * - Coupling C5 dozeHand around wrist pivot (582, 334) keeps raised palm seated against the cheek
 *   with zero duplicate fingers or wrist step.
 */
export const ERI_RIG_MOTION_ENVELOPE: RigMotionEnvelope = {
  maxHeadShiftX: 3.6,
  maxHeadShiftY: 3.8,
  headPitchUpScale: 0.22,
  maxHeadRotRad: 0.072,
  maxHeadSkewX: 0.014,
  maxJawCompositeShiftX: 6.4,
  maxBodyShiftX: 4.0,
  maxBodyRotRad: 0.022,
  dozeHandHeadFollowX: 0,
  dozeHandHeadFollowY: 0,
  dozeHandPivot: { x: 603, y: 330 },
};

const XIAOYU_DESK_PROPS: DeskPropSpec[] = [
  {
    id: 'calendar',
    label: '木质翻页台历',
    description: '记录每天在窗前攒下的专注页数',
    layer: 'behind-body',
    hitRect: { minX: 370, maxX: 434, minY: 562, maxY: 638 },
    drawRect: { minX: 356, maxX: 436, minY: 560, maxY: 640 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/calendar.webp' },
    interactionLines: {
      default: [
        '今天也在日历上留了一页安静的专注记录呢。',
        '时间一格一格往前走，我们在窗边慢慢来就好。',
      ],
    },
    motionOnClick: 'nod',
    expressionOnClick: 'calm',
    ambientEffect: 'none',
  },
  {
    id: 'cat',
    label: '窗台打盹小猫',
    description: '爱在雨声和电钢和弦里打呼噜的监工',
    layer: 'behind-body',
    hitRect: { minX: 904, maxX: 1012, minY: 486, maxY: 572 },
    drawRect: { minX: 896, maxX: 1020, minY: 478, maxY: 578 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/cat.webp' },
    interactionLines: {
      default: [
        '它一听见雨声和电钢和弦，就缩成一团打呼噜了。',
        '轻点摸它哦，窗边最会摸鱼的小监工正在值班。',
      ],
    },
    motionOnClick: 'tilt',
    expressionOnClick: 'happy',
    ambientEffect: 'none',
  },
  {
    id: 'candle',
    label: '琥珀香薰蜡烛',
    description: '点击点亮或吹熄雪松柑橘香薰',
    layer: 'front-desk',
    hitRect: { minX: 862, maxX: 914, minY: 672, maxY: 748 },
    drawRect: { minX: 858, maxX: 928, minY: 666, maxY: 750 },
    defaultState: 'on',
    stateOrder: ['on', 'off'],
    stateAssets: {
      on: '/art/props/xiaoyu/candle-on.webp',
      off: '/art/props/xiaoyu/candle-off.webp',
    },
    stateLabels: { on: '已点亮', off: '已熄灭' },
    unlockMilestoneId: 'm-01h',
    interactionLines: {
      on: ['点上雪松和柑橘香薰，整个桌面都暖起来了。'],
      off: ['先把烛火吹熄，留一点淡淡的余香就好。'],
    },
    motionOnClick: 'nod',
    expressionOnClick: 'happy',
    ambientEffect: 'candle-glow',
    effectPivot: { x: 895, y: 690 },
  },
  {
    id: 'cassette',
    label: '复古卡带机',
    description: '点击切换慢板 Lo-Fi 磁带播放状态',
    layer: 'front-desk',
    hitRect: { minX: 1054, maxX: 1178, minY: 676, maxY: 748 },
    drawRect: { minX: 1048, maxX: 1184, minY: 670, maxY: 750 },
    defaultState: 'off',
    stateOrder: ['off', 'on'],
    stateAssets: {
      off: '/art/props/xiaoyu/cassette-off.webp',
      on: '/art/props/xiaoyu/cassette-on.webp',
    },
    stateLabels: { off: '暂停', on: '转动中' },
    unlockMilestoneId: 'm-03h',
    interactionLines: {
      on: ['磁带轻轻转起来了，这一面录的是我最喜欢的慢板和弦。'],
      off: ['咔哒一声按下暂停键，听一会儿窗外的自然声吧。'],
    },
    motionOnClick: 'tilt',
    expressionOnClick: 'happy',
    ambientEffect: 'music-notes',
    effectPivot: { x: 1116, y: 690 },
  },
  {
    id: 'polaroid',
    label: '拍立得相片',
    description: '夹在木座上的窗边晚霞留影',
    layer: 'front-desk',
    hitRect: { minX: 774, maxX: 838, minY: 692, maxY: 752 },
    drawRect: { minX: 766, maxX: 846, minY: 688, maxY: 754 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/polaroid.webp' },
    unlockMilestoneId: 'm-06h',
    interactionLines: {
      default: [
        '这是上次雨停时在窗边随手拍的晚霞，显影颜色意外很温柔。',
        '每次卡壳的时候看一眼照片，就会想起慢下来的感觉。',
      ],
    },
    motionOnClick: 'nod',
    expressionOnClick: 'blush',
    ambientEffect: 'none',
  },
  {
    id: 'kettle',
    label: '红铜手冲壶',
    description: '细口温水手冲壶，袅袅冒着热气',
    layer: 'front-desk',
    hitRect: { minX: 1052, maxX: 1152, minY: 572, maxY: 666 },
    drawRect: { minX: 1044, maxX: 1158, minY: 564, maxY: 670 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/kettle.webp' },
    unlockMilestoneId: 'm-10h',
    interactionLines: {
      default: [
        '水温刚好落在九十度左右，等这轮结束给你续一杯热的。',
        '细细一圈水流冲下去，连空气里都是烘焙香气。',
      ],
    },
    motionOnClick: 'breeze',
    expressionOnClick: 'happy',
    ambientEffect: 'steam',
    effectPivot: { x: 1074, y: 586 },
  },
  {
    id: 'vase',
    label: '干花素陶瓶',
    description: '窗台上的洋甘菊与尤加利干花',
    layer: 'behind-body',
    hitRect: { minX: 1030, maxX: 1112, minY: 468, maxY: 564 },
    drawRect: { minX: 1024, maxX: 1118, minY: 458, maxY: 568 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/vase.webp' },
    unlockMilestoneId: 'm-20h',
    interactionLines: {
      default: [
        '洋甘菊和尤加利晒干以后，可以陪我们度过好几个季节。',
        '风从窗缝吹进来时，花枝会跟着轻轻晃一下。',
      ],
    },
    motionOnClick: 'tilt',
    expressionOnClick: 'calm',
    ambientEffect: 'none',
  },
  {
    id: 'globe',
    label: '黄铜迷你地球仪',
    description: '搁在旧书上的复古黄铜摆件',
    layer: 'front-desk',
    hitRect: { minX: 1172, maxX: 1260, minY: 552, maxY: 654 },
    drawRect: { minX: 1166, maxX: 1266, minY: 548, maxY: 658 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/xiaoyu/globe.webp' },
    unlockMilestoneId: 'm-35h',
    interactionLines: {
      default: [
        '轻轻转一下地球仪，真想以后也去看看世界各地不同的雨天。',
        '我们已经一起攒下好多专注小时了，下一站想去哪里？',
      ],
    },
    motionOnClick: 'hop',
    expressionOnClick: 'happy',
    ambientEffect: 'none',
  },
];

const ERI_DESK_PROPS: DeskPropSpec[] = [
  {
    id: 'clock',
    label: '极简翻页钟',
    description: '安静精准的工业风桌面时钟',
    layer: 'behind-body',
    hitRect: { minX: 318, maxX: 422, minY: 486, maxY: 566 },
    drawRect: { minX: 312, maxX: 426, minY: 480, maxY: 570 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/clock.webp' },
    interactionLines: {
      default: [
        '走时误差不到半秒。节奏稳下来，效率自然会跟上。',
        '不用频繁看表，专注块结束时我会提醒你。',
      ],
    },
    motionOnClick: 'subtle_nod',
    expressionOnClick: 'cool',
    ambientEffect: 'flip-clock',
  },
  {
    id: 'cat',
    label: '窗台黑猫',
    description: '点击切换黑猫清醒或眯眼小憩状态',
    layer: 'behind-body',
    hitRect: { minX: 916, maxX: 1032, minY: 472, maxY: 566 },
    drawRect: { minX: 910, maxX: 1038, minY: 464, maxY: 572 },
    defaultState: 'awake',
    stateOrder: ['awake', 'sleep'],
    stateAssets: {
      awake: '/art/props/eri/cat-awake.webp',
      sleep: '/art/props/eri/cat-sleep.webp',
    },
    stateLabels: { awake: '清醒', sleep: '眯眼' },
    interactionLines: {
      awake: ['它比我更擅长盯着霓虹车流发呆，但从不打断工作。'],
      sleep: ['团起来睡着了……看来现在的白噪音频率很合适。'],
    },
    motionOnClick: 'glance_away',
    expressionOnClick: 'smirk',
    ambientEffect: 'none',
  },
  {
    id: 'cradle',
    label: '金属牛顿摆',
    description: '拉丝钢球节律摆件，理清思路用',
    layer: 'behind-body',
    hitRect: { minX: 204, maxX: 306, minY: 476, maxY: 566 },
    drawRect: { minX: 198, maxX: 312, minY: 470, maxY: 570 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/cradle.webp' },
    unlockMilestoneId: 'm-01h',
    interactionLines: {
      default: [
        '动量守恒，清脆利落。思路卡住的时候听两声刚好醒神。',
        '像写代码或剪辑一样，每一次推进都有因果可循。',
      ],
    },
    motionOnClick: 'subtle_nod',
    expressionOnClick: 'think',
    ambientEffect: 'none',
  },
  {
    id: 'camera',
    label: '迷你 DV 摄像机',
    description: '点击切换窗外夜雨延时录制状态',
    layer: 'front-desk',
    hitRect: { minX: 82, maxX: 192, minY: 580, maxY: 656 },
    drawRect: { minX: 78, maxX: 196, minY: 576, maxY: 658 },
    defaultState: 'idle',
    stateOrder: ['idle', 'active'],
    stateAssets: {
      idle: '/art/props/eri/camera-idle.webp',
      active: '/art/props/eri/camera-active.webp',
    },
    stateLabels: { idle: '待机', active: '录制中' },
    unlockMilestoneId: 'm-03h',
    interactionLines: {
      active: ['Tally 红灯亮了——顺手把今晚窗外的雨夜光轨记一卷。'],
      idle: ['停录待机。素材够用了，把注意力收回到手头的任务吧。'],
    },
    motionOnClick: 'adjust_glasses',
    expressionOnClick: 'cool',
    ambientEffect: 'pulse-red',
    effectPivot: { x: 168, y: 602 },
  },
  {
    id: 'filmcan',
    label: '35mm 胶片盒',
    description: '装有 400 度黑白胶卷的金属片盒',
    layer: 'front-desk',
    hitRect: { minX: 284, maxX: 374, minY: 602, maxY: 658 },
    drawRect: { minX: 280, maxX: 378, minY: 600, maxY: 660 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/filmcan.webp' },
    unlockMilestoneId: 'm-06h',
    interactionLines: {
      default: [
        '里面是 400 度黑白卷，暗部颗粒比数码传感器克制得多。',
        '每一格曝光都有成本，所以按下快门前得先想清楚。',
      ],
    },
    motionOnClick: 'subtle_nod',
    expressionOnClick: 'think',
    ambientEffect: 'none',
  },
  {
    id: 'handheld',
    label: '复古掌机',
    description: '休息时段限定的哑光黑掌机',
    layer: 'front-desk',
    hitRect: { minX: 1072, maxX: 1144, minY: 686, maxY: 750 },
    drawRect: { minX: 1070, maxX: 1146, minY: 670, maxY: 752 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/handheld.webp' },
    unlockMilestoneId: 'm-10h',
    interactionLines: {
      default: [
        '仅限休息时段解禁。现在还在专注块里，先别碰十字键。',
        '通关存档我还留着，等你今天收工再开一局。',
      ],
    },
    motionOnClick: 'glance_away',
    expressionOnClick: 'smirk',
    ambientEffect: 'none',
  },
  {
    id: 'hourglass',
    label: '极简金属沙漏',
    description: '十五分钟拉丝铝框动态沙漏（点击翻转重计）',
    layer: 'front-desk',
    hitRect: { minX: 866, maxX: 930, minY: 658, maxY: 746 },
    drawRect: { minX: 862, maxX: 934, minY: 652, maxY: 748 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/hourglass.webp' },
    unlockMilestoneId: 'm-20h',
    interactionLines: {
      default: [
        '流完刚好十五分钟，比弹窗更能直观感知时间流逝。',
        '翻过来就是新的一轮，先把最硬的那块骨头啃掉。',
      ],
    },
    motionOnClick: 'subtle_nod',
    expressionOnClick: 'cool',
    ambientEffect: 'hourglass-sand',
  },
  {
    id: 'turntable',
    label: '桌面黑胶唱机',
    description: '33⅓ 转私藏黑胶唱盘',
    layer: 'behind-body',
    hitRect: { minX: 82, maxX: 190, minY: 484, maxY: 566 },
    drawRect: { minX: 78, maxX: 194, minY: 478, maxY: 570 },
    defaultState: 'default',
    stateOrder: ['default'],
    stateAssets: { default: '/art/props/eri/turntable.webp' },
    unlockMilestoneId: 'm-35h',
    interactionLines: {
      default: [
        '33⅓ 转，底噪克制得恰到好处。这是陪你走到这里才拆封的私藏盘。',
        '唱针落稳了。接下来的长程专注，交给这张唱片打底。',
      ],
    },
    motionOnClick: 'adjust_glasses',
    expressionOnClick: 'smirk',
    ambientEffect: 'music-notes',
    effectPivot: { x: 136, y: 496 },
  },
];

export function isDeskPropUnlocked(
  prop: DeskPropSpec,
  packId: string,
  unlockedMilestones?: readonly string[],
  unlockedProps?: readonly string[],
  unlockAllPreview = false,
): boolean {
  if (unlockAllPreview || !prop.unlockMilestoneId) return true;
  if (unlockedMilestones?.includes(prop.unlockMilestoneId)) return true;
  if (unlockedProps?.includes(prop.id) || unlockedProps?.includes(`${packId}:${prop.id}`)) {
    return true;
  }
  return false;
}

export function resolveDeskPropState(
  prop: DeskPropSpec,
  packId: string,
  deskPropStates?: Record<string, string>,
): string {
  const raw = deskPropStates?.[`${packId}:${prop.id}`] ?? deskPropStates?.[prop.id];
  if (raw && raw in prop.stateAssets) {
    return raw;
  }
  return prop.defaultState;
}

export const XIAOYU_RIG_MANIFEST: RigManifest & {
  hairstyles: Record<RigHairstyleId, import('../companionRigTypes').HairStyleAssets>;
} = {
  id: 'xiaoyu',
  label: '窗前书房 · 小屿',
  characterName: '小屿',
  focusPoseLabel: '专注写字',
  glassesLabel: '金丝眼镜',
  lampLabel: '黄铜台灯',
  recommendedScene: 'window-rain',
  width: 1344,
  height: 756,
  deskBackEdgeY: 642,
  hitRegions: {
    lamp: { minX: 150, maxX: 368, minY: 360, maxY: 705 },
    companion: { minX: 460, maxX: 885, minY: 85, maxY: 665 },
    notebook: { minX: 310, maxX: 615, minY: 640, maxY: 748 },
    mug: { minX: 915, maxX: 1050, minY: 600, maxY: 725 },
  },
  pivots: {
    torso: { x: 671, y: 658 },
    neck: { x: 671, y: 362 },
    headCenter: { x: 671, y: 266 },
    leftEye: { x: 631, y: 267 },
    rightEye: { x: 712, y: 267 },
    mouth: { x: 671, y: 325 },
    cheekLeft: { x: 620, y: 297 },
    cheekRight: { x: 722, y: 297 },
    lampBulb: { x: 300, y: 463 },
    mugDeskRim: { x: 972, y: 622 },
    mugBreakRim: { x: 672, y: 576 },
  },
  eyeSocketRadii: {
    rx: 20,
    ry: 15,
    maxGazeX: 5.2,
    maxGazeY: 2.6,
    clipOffsetY: 4,
    lensClipRx: 25,
    lensClipRy: 21,
    lensClipOffsetY: 2,
  },
  dozeSideHairClipY: 350,
  staticLayers: {
    roomDesk: '/art/rig/room-desk.webp',
    roomDeskLit: '/art/rig/room-desk-lit.webp',
    lampOn: '/art/rig/lamp-on.webp',
    lampOff: '/art/rig/lamp-off.webp',
    mugDesk: '/art/rig/mug-desk.webp',
  },
  bodies: {
    idle: '/art/rig/body-idle.webp',
    focus: '/art/rig/body-focus.webp',
    focusBase: '/art/rig/body-focus-base.webp',
    break: '/art/rig/body-break.webp',
    doze: '/art/rig/body-doze.webp',
  },
  foregroundArms: {
    focusPen: '/art/rig/arm-focus-pen.webp',
    focusPenPivot: { x: 515, y: 625 },
    dozeHand: '/art/rig/hand-doze-front.webp',
  },
  motionEnvelope: DEFAULT_RIG_MOTION_ENVELOPE,
  behaviorProfile: DEFAULT_WARM_BEHAVIOR_PROFILE,
  deskProps: XIAOYU_DESK_PROPS,
  petSprites: {
    idle: '/art/pet/xiaoyu/idle.webp',
    focus: '/art/pet/xiaoyu/focus.webp',
    break: '/art/pet/xiaoyu/break.webp',
    alert: '/art/pet/xiaoyu/alert.webp',
    sleep: '/art/pet/xiaoyu/sleep.webp',
    cheer: '/art/pet/xiaoyu/cheer.webp',
  },
  head: {
    base: '/art/rig/head-base.webp',
    sclera: '/art/rig/head-sclera.webp',
    irises: '/art/rig/eyes-irises.webp',
    eyeRim: '/art/rig/head-eye-rim.webp',
    eyeHalf: '/art/rig/patch-eye-half.webp',
    eyeClosed: '/art/rig/patch-eye-closed.webp',
    eyeHappy: '/art/rig/patch-eye-happy.webp',
    eyeThink: '/art/rig/patch-eye-think.webp',
    mouthMid: '/art/rig/patch-mouth-mid.webp',
    mouthHappy: '/art/rig/patch-mouth-happy.webp',
    mouthTalk: '/art/rig/patch-mouth-talk.webp',
    mouthSurprised: '/art/rig/patch-mouth-surprised.webp',
    mouthFlat: '/art/rig/patch-mouth-flat.webp',
  },
  hairstyles: {
    bun: {
      id: 'bun',
      label: '经典丸子头',
      back: '/art/rig/hair-bun-back.webp',
      bangs: '/art/rig/hair-bun-bangs.webp',
      sideLeft: '/art/rig/hair-bun-side-l.webp',
      sideRight: '/art/rig/hair-bun-side-r.webp',
      backPivot: { x: 671, y: 136 },
      bangsPivot: { x: 671, y: 122 },
      sideLeftPivot: { x: 596, y: 190 },
      sideRightPivot: { x: 746, y: 190 },
      springStiffness: 68,
      springDamping: 8.8,
      swayScale: 1.0,
    },
    long: {
      id: 'long',
      label: '温柔披肩长发',
      back: '/art/rig/hair-long-back.webp',
      bangs: '/art/rig/hair-long-bangs.webp',
      sideLeft: '/art/rig/hair-long-side-l.webp',
      sideRight: '/art/rig/hair-long-side-r.webp',
      backPivot: { x: 671, y: 135 },
      bangsPivot: { x: 671, y: 122 },
      sideLeftPivot: { x: 612, y: 154 },
      sideRightPivot: { x: 730, y: 154 },
      springStiffness: 40,
      springDamping: 6.2,
      swayScale: 1.35,
    },
  },
  accessories: {
    glasses: '/art/rig/acc-glasses.webp',
  },
};

export interface CompanionRuntimeState {
  pose: RigPoseId;
  expression: RigExpressionId;
  hairstyle: RigHairstyleId;
  glassesOn: boolean;
  lampLit: boolean;
  musicPlaying: boolean;
  speaking: boolean;
  /** Instantaneous Web Audio speech RMS amplitude (0..1) when AI voice plays, or null */
  speechLevel?: number | null;
  /** Normalized pointer position (-1..+1 relative to viewport center) */
  pointerX: number;
  pointerY: number;
  pointerActive: boolean;
  /** Temporary excitement/reaction impulse (e.g., clicked character or completed To-Do) */
  reactionBoost: number;
  /** True when OS/browser requests reduced motion (softens sway without freezing the rig) */
  reducedMotion?: boolean;
  /** True when low-power / battery eco mode is active (halves ambient dust/steam draw ops) */
  lowPower?: boolean;
  /** Active character renderer backend ('classic' | 'canvas-enhanced' | 'webgl-mesh') */
  renderMode?: RigRenderMode;
  /** Persisted desk prop state map keyed by `${packId}:${propId}` or `propId` */
  deskPropStates?: Record<string, string>;
  /** Unlocked desk prop IDs for the active pack (omitted = unlocked-by-default props only) */
  unlockedDeskPropIds?: ReadonlySet<string> | readonly string[];
  /** Currently hovered desk prop ID for subtle highlight */
  hoveredPropId?: string | null;
  /** Wall-clock click timestamps (ms) for one-shot prop animations such as hourglass 180° flip */
  propFlipAtMs?: Record<string, number>;
  /** Optional active Pomodoro progress (0..1) so desk hourglass reflects live focus flow */
  timerProgress?: number | null;
  debug: RigDebugOverrides | null;
}

export interface TrimmedRigBitmap {
  bitmap: ImageBitmap;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LoadedRigAssets {
  images: Map<string, HTMLImageElement>;
  /** Tightly cropped GPU-ready ImageBitmaps (eliminates ~89% transparent overdraw & RGBA RAM). */
  bitmaps?: Map<string, TrimmedRigBitmap>;
  ready: boolean;
}

export const ERI_RIG_MANIFEST: RigManifest = {
  id: 'eri',
  label: '都市窗台 · 绘里',
  characterName: '绘里',
  focusPoseLabel: '专注码字',
  glassesLabel: '细框眼镜',
  lampLabel: '蘑菇台灯',
  recommendedScene: 'urban-neon-rain',
  width: 1344,
  height: 756,
  deskBackEdgeY: 622,
  hitRegions: {
    lamp: { minX: 1090, maxX: 1275, minY: 475, maxY: 685 },
    companion: { minX: 430, maxX: 905, minY: 85, maxY: 650 },
    notebook: { minX: 480, maxX: 860, minY: 645, maxY: 740 },
    mug: { minX: 935, maxX: 1065, minY: 595, maxY: 710 },
  },
  pivots: {
    torso: { x: 672, y: 630 },
    neck: { x: 671, y: 334 },
    headCenter: { x: 671, y: 236 },
    leftEye: { x: 635, y: 238 },
    rightEye: { x: 708, y: 238 },
    mouth: { x: 671, y: 300 },
    cheekLeft: { x: 622, y: 270 },
    cheekRight: { x: 722, y: 270 },
    lampBulb: { x: 1184, y: 558 },
    mugDeskRim: { x: 992, y: 612 },
    mugBreakRim: { x: 672, y: 545 },
  },
  eyeSocketRadii: {
    rx: 19,
    ry: 11,
    maxGazeX: 4.5,
    maxGazeY: 1.9,
    clipOffsetY: 0,
    lensClipRx: 26,
    lensClipRy: 19,
    lensClipOffsetY: 5,
  },
  staticLayers: {
    roomDesk: '/art/packs/eri/room-desk.webp',
    roomDeskLit: '/art/packs/eri/room-desk-lit.webp',
    lampOn: '/art/packs/eri/lamp-on.webp',
    lampOff: '/art/packs/eri/lamp-off.webp',
    mugDesk: '/art/packs/eri/mug-desk.webp',
  },
  bodies: {
    idle: '/art/packs/eri/body-idle.webp',
    idleBase: '/art/packs/eri/body-idle-base.webp',
    focus: '/art/packs/eri/body-focus.webp',
    focusBase: '/art/packs/eri/body-focus-base.webp',
    break: '/art/packs/eri/body-break.webp',
    doze: '/art/packs/eri/body-doze.webp',
  },
  foregroundArms: {
    idleRightArm: '/art/packs/eri/arm-idle-right.webp',
    focusPen: '/art/packs/eri/arm-focus-pen.webp',
    focusPenPivot: { x: 528, y: 638 },
    dozeHand: '/art/packs/eri/hand-doze-front.webp',
    adjustGlasses: '/art/packs/eri/arm-adjust-glasses.webp',
    adjustGlassesPivot: { x: 484, y: 602 },
    adjustGlassesTipAnchor: { x: 656, y: 244 },
    glassesBridgeAnchor: { x: 662, y: 242 },
  },
  motionEnvelope: ERI_RIG_MOTION_ENVELOPE,
  behaviorProfile: ERI_COOL_BEHAVIOR_PROFILE,
  deskProps: ERI_DESK_PROPS,
  petSprites: {
    idle: '/art/pet/eri/idle.webp',
    focus: '/art/pet/eri/focus.webp',
    break: '/art/pet/eri/break.webp',
    alert: '/art/pet/eri/alert.webp',
    sleep: '/art/pet/eri/sleep.webp',
    glasses: '/art/pet/eri/glasses.webp',
  },
  head: {
    base: '/art/packs/eri/head-base.webp',
    sclera: '/art/packs/eri/head-sclera.webp',
    irises: '/art/packs/eri/eyes-irises.webp',
    eyeRim: '/art/packs/eri/head-eye-rim.webp',
    eyeHalf: '/art/packs/eri/patch-eye-half.webp',
    eyeClosed: '/art/packs/eri/patch-eye-closed.webp',
    eyeHappy: '/art/packs/eri/patch-eye-happy.webp',
    eyeCool: '/art/packs/eri/patch-eye-cool.webp',
    eyeThink: '/art/packs/eri/patch-eye-think.webp',
    mouthMid: '/art/packs/eri/patch-mouth-mid.webp',
    mouthHappy: '/art/packs/eri/patch-mouth-happy.webp',
    mouthTalk: '/art/packs/eri/patch-mouth-talk.webp',
    mouthSurprised: '/art/packs/eri/patch-mouth-surprised.webp',
    mouthSmirk: '/art/packs/eri/patch-mouth-smirk.webp',
    mouthFlat: '/art/packs/eri/patch-mouth-flat.webp',
  },
  hairstyles: {
    bun: {
      id: 'bun',
      label: '漫画碎短发',
      back: '/art/packs/eri/hair-short-back.webp',
      bangs: '/art/packs/eri/hair-short-bangs.webp',
      backPivot: { x: 672, y: 118 },
      bangsPivot: { x: 672, y: 102 },
      springStiffness: 72,
      springDamping: 9.2,
      swayScale: 0.72,
    },
  },
  accessories: {
    glasses: '/art/packs/eri/acc-glasses.webp',
  },
};

export const RIG_PACKS: Record<string, RigManifest> = {
  xiaoyu: XIAOYU_RIG_MANIFEST,
  eri: ERI_RIG_MANIFEST,
};

export function listRigPacks(): RigManifest[] {
  return Object.values(RIG_PACKS);
}

export function getRigManifest(packId?: string): RigManifest {
  if (packId && RIG_PACKS[packId]) {
    return RIG_PACKS[packId];
  }
  return XIAOYU_RIG_MANIFEST;
}

const URBAN_SCENES = new Set<BuiltinBackgroundId>([
  'urban-neon-rain',
  'cinema-dusk-rooftop',
  'dawn-metro-bay',
  'midnight-snow-tower',
]);

/**
 * Recommends a mood-matched counterpart window scene when switching between
 * pastoral (xiaoyu) and modern urban (eri) companion packs.
 * Returns null if the user chose 'none' or is already on a matching scene family.
 */
export function resolveCompanionPackScene(
  currentSceneId: BuiltinBackgroundId,
  nextPackId: CompanionPackId,
  unlockedScenes?: string[],
): BuiltinBackgroundId | null {
  if (currentSceneId === 'none') return null;
  const isCurrentUrban = URBAN_SCENES.has(currentSceneId);
  const unlocked = unlockedScenes ? new Set(unlockedScenes) : null;

  if (nextPackId === 'eri') {
    if (isCurrentUrban) return null;
    switch (currentSceneId) {
      case 'window-rain':
        return 'urban-neon-rain';
      case 'sakura-dusk':
        return 'cinema-dusk-rooftop';
      case 'misty-hills':
      case 'bamboo-courtyard':
        return 'dawn-metro-bay';
      case 'starlit-horizon':
      case 'hearth-cabin':
        return 'midnight-snow-tower';
      default:
        return 'urban-neon-rain';
    }
  }

  if (!isCurrentUrban) return null;
  switch (currentSceneId) {
    case 'urban-neon-rain':
      return 'window-rain';
    case 'cinema-dusk-rooftop':
      return !unlocked || unlocked.has('sakura-dusk') ? 'sakura-dusk' : 'misty-hills';
    case 'dawn-metro-bay':
      return 'misty-hills';
    case 'midnight-snow-tower':
      return !unlocked || unlocked.has('hearth-cabin') ? 'hearth-cabin' : 'starlit-horizon';
    default:
      return 'window-rain';
  }
}

export function collectManifestUrls(manifest: RigManifest): string[] {
  const urls = new Set<string>([
    manifest.staticLayers.roomDesk,
    manifest.staticLayers.lampOn,
    manifest.staticLayers.lampOff,
    manifest.staticLayers.mugDesk,
    manifest.bodies.idle,
    manifest.bodies.focus,
    manifest.bodies.break,
    manifest.bodies.doze,
    manifest.head.base,
    manifest.head.sclera,
    manifest.head.irises,
    manifest.head.eyeRim,
    manifest.head.eyeHalf,
    manifest.head.eyeClosed,
    manifest.head.eyeHappy,
    manifest.head.mouthMid,
    manifest.head.mouthHappy,
    manifest.head.mouthTalk,
    manifest.head.mouthSurprised,
    manifest.accessories.glasses,
  ]);

  if (manifest.head.eyeCool) urls.add(manifest.head.eyeCool);
  if (manifest.head.eyeThink) urls.add(manifest.head.eyeThink);
  if (manifest.head.mouthSmirk) urls.add(manifest.head.mouthSmirk);
  if (manifest.head.mouthFlat) urls.add(manifest.head.mouthFlat);

  if (manifest.staticLayers.roomDeskLit) {
    urls.add(manifest.staticLayers.roomDeskLit);
  }
  if (manifest.bodies.idleBase) {
    urls.add(manifest.bodies.idleBase);
  }
  if (manifest.bodies.focusBase) {
    urls.add(manifest.bodies.focusBase);
  }
  if (manifest.foregroundArms?.idleRightArm) {
    urls.add(manifest.foregroundArms.idleRightArm);
  }
  if (manifest.foregroundArms?.focusPen) {
    urls.add(manifest.foregroundArms.focusPen);
  }
  if (manifest.foregroundArms?.dozeHand) {
    urls.add(manifest.foregroundArms.dozeHand);
  }
  if (manifest.foregroundArms?.adjustGlasses) {
    urls.add(manifest.foregroundArms.adjustGlasses);
  }

  for (const hair of Object.values(manifest.hairstyles)) {
    if (!hair) continue;
    urls.add(hair.back);
    urls.add(hair.bangs);
    if (hair.sideLeft) urls.add(hair.sideLeft);
    if (hair.sideRight) urls.add(hair.sideRight);
  }

  if (manifest.deskProps) {
    for (const prop of manifest.deskProps) {
      for (const assetUrl of Object.values(prop.stateAssets)) {
        if (assetUrl) urls.add(assetUrl);
      }
    }
  }

  return Array.from(urls);
}

export function hasRigAsset(assets: LoadedRigAssets, url?: string | null): boolean {
  if (!url) return false;
  return Boolean(assets.bitmaps?.has(url) || assets.images.has(url));
}

interface PrewarmEntry {
  promise: Promise<LoadedRigAssets>;
  timerId: number | null;
}

const PREWARM_EXPIRY_MS = 30_000;
const prewarmedAssets = new Map<string, PrewarmEntry>();

async function loadRigAssetsInternal(manifest: RigManifest): Promise<LoadedRigAssets> {
  const urls = collectManifestUrls(manifest);
  const images = new Map<string, HTMLImageElement>();
  const bitmaps = new Map<string, TrimmedRigBitmap>();
  const canCreateBitmap = typeof createImageBitmap === 'function';

  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            const bound = RIG_LAYER_BOUNDS[url];
            if (
              canCreateBitmap &&
              bound &&
              img.naturalWidth === manifest.width &&
              img.naturalHeight === manifest.height
            ) {
              void createImageBitmap(img, bound.x, bound.y, bound.w, bound.h)
                .then((bitmap) => {
                  // Store ONLY the tight-cropped ImageBitmap so the full 1344x756 HTMLImageElement
                  // becomes immediately eligible for GC (~89% less decoded RGBA RAM)
                  bitmaps.set(url, {
                    bitmap,
                    x: bound.x,
                    y: bound.y,
                    w: bound.w,
                    h: bound.h,
                  });
                })
                .catch(() => {
                  // Gracefully fall back to HTMLImageElement sub-rect drawImage
                  images.set(url, img);
                })
                .finally(() => resolve());
              return;
            }
            images.set(url, img);
            resolve();
          };
          img.onerror = () => {
            // Gracefully tolerate missing optional variant assets during progressive loading
            resolve();
          };
          img.src = url;
        }),
    ),
  );

  const result: LoadedRigAssets = {
    images,
    ...(bitmaps.size > 0 ? { bitmaps } : {}),
    ready: false,
  };
  result.ready =
    hasRigAsset(result, manifest.staticLayers.roomDesk) &&
    hasRigAsset(result, manifest.head.base) &&
    hasRigAsset(result, manifest.bodies.idle) &&
    hasRigAsset(result, manifest.hairstyles.bun.back) &&
    hasRigAsset(result, manifest.hairstyles.bun.bangs);
  return result;
}

/**
 * Starts fetching & off-main-thread decoding of a rig pack during app bootstrap
 * so the subsequent `preloadRigAssets` call in CompanionStage resolves immediately.
 * Automatically disposes unconsumed prewarmed bitmaps after 30s to prevent leaks.
 */
export function prewarmRigAssets(manifest: RigManifest = XIAOYU_RIG_MANIFEST): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (prewarmedAssets.has(manifest.id)) return;
  const promise = loadRigAssetsInternal(manifest);
  const entry: PrewarmEntry = {
    promise,
    timerId: window.setTimeout(() => {
      if (prewarmedAssets.get(manifest.id) !== entry) return;
      prewarmedAssets.delete(manifest.id);
      void promise.then((loaded) => releaseRigAssets(loaded)).catch(() => {});
    }, PREWARM_EXPIRY_MS),
  };
  prewarmedAssets.set(manifest.id, entry);
  void promise.catch(() => {
    if (prewarmedAssets.get(manifest.id) === entry) {
      if (entry.timerId !== null) window.clearTimeout(entry.timerId);
      prewarmedAssets.delete(manifest.id);
    }
  });
}

export function clearPrewarmedRigAssets(): void {
  for (const [id, entry] of prewarmedAssets.entries()) {
    if (entry.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(entry.timerId);
    }
    prewarmedAssets.delete(id);
    void entry.promise.then((loaded) => releaseRigAssets(loaded)).catch(() => {});
  }
}

export async function preloadRigAssets(
  manifest: RigManifest = XIAOYU_RIG_MANIFEST,
): Promise<LoadedRigAssets> {
  const prewarmed = prewarmedAssets.get(manifest.id);
  if (prewarmed) {
    if (prewarmed.timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(prewarmed.timerId);
    }
    prewarmedAssets.delete(manifest.id);
    return prewarmed.promise;
  }
  return loadRigAssetsInternal(manifest);
}

export interface RigAssetMemoryEstimate {
  bitmapCount: number;
  fallbackImageCount: number;
  estimatedRgbaBytes: number;
}

/**
 * Estimates decoded RGBA texture memory held by the active rig pack
 * (4 bytes per pixel across tight-cropped ImageBitmaps + uncropped HTMLImageElements).
 */
export function estimateRigAssetsMemory(
  assets: LoadedRigAssets | null | undefined,
  manifest: RigManifest = XIAOYU_RIG_MANIFEST,
): RigAssetMemoryEstimate {
  if (!assets) {
    return { bitmapCount: 0, fallbackImageCount: 0, estimatedRgbaBytes: 0 };
  }
  let estimatedRgbaBytes = 0;
  let bitmapCount = 0;
  if (assets.bitmaps) {
    for (const entry of assets.bitmaps.values()) {
      bitmapCount += 1;
      estimatedRgbaBytes += Math.max(0, entry.w) * Math.max(0, entry.h) * 4;
    }
  }
  let fallbackImageCount = 0;
  for (const [url, img] of assets.images.entries()) {
    if (assets.bitmaps?.has(url)) continue;
    fallbackImageCount += 1;
    const w = img.naturalWidth || manifest.width;
    const h = img.naturalHeight || manifest.height;
    estimatedRgbaBytes += Math.max(0, w) * Math.max(0, h) * 4;
  }
  return { bitmapCount, fallbackImageCount, estimatedRgbaBytes };
}

/**
 * Explicitly frees trimmed GPU ImageBitmap allocations when switching companion packs
 * or unmounting the stage so old pack textures do not linger in GPU/RAM.
 */
export function releaseRigAssets(assets: LoadedRigAssets | null | undefined): void {
  if (!assets?.bitmaps) return;
  for (const entry of assets.bitmaps.values()) {
    try {
      entry.bitmap.close();
    } catch {
      // ignore if already closed
    }
  }
  assets.bitmaps.clear();
}
