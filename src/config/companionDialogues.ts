import type {
  AmbiencePresetId,
  BuiltinBackgroundId,
  CompanionPackId,
  SpaceTheme,
} from '../types';

export interface DialogueChoice {
  label: string;
  reply: string;
}

export interface CompanionDialogue {
  id: string;
  tag: string;
  text: string;
  choices?: DialogueChoice[];
  /** Optional deterministic Route D offline MP3 clip ID (public/audio/bubbles/<packId>/<audioClipId>.mp3) */
  audioClipId?: string;
  /** Override speech behavior for specific whispers (e.g., schedule remindWithVoice). */
  voiceMode?: 'default' | 'force' | 'silent';
  /** Present on schedule reminder whispers to enable inline Complete / Snooze actions. */
  scheduleId?: string;
  snoozeMinutes?: number;
  /** Marks a focus-complete whisper so useCompanionDialogue can optionally invoke AI. */
  triggerKind?: 'focus-complete' | 'return-greeting' | 'memory-echo';
  /** Concise diagnostic reason shown gently when an AI reply falls back to offline text. */
  fallbackHint?: string;
  /** Whether the fallback error is actionable by opening AI settings (e.g., missing/invalid API Key). */
  needsAiConfig?: boolean;
}

export const COMPANION_NAME = '小屿';

export const BREAK_TOPICS: CompanionDialogue[] = [
  {
    id: 'break-water',
    tag: '小憩时间',
    text: '这一轮辛苦啦。肩膀先放下来一点，去倒杯温水或者看看窗外吧？',
    choices: [
      { label: '去接杯温水', reply: '嗯，我也刚泡了热茶。回来的时候不用急，我们慢慢开始下一段。' },
      { label: '伸个懒腰继续歇会儿', reply: '好呀，闭眼深呼吸三下也很管用，这段时间什么都不用想。' },
    ],
  },
  {
    id: 'break-progress',
    tag: '日常闲聊',
    text: '我刚把手头那页笔记整理完，感觉思路松快了不少。你刚才那件事进行得还顺手吗？',
    choices: [
      { label: '还挺顺利的', reply: '真好，这种一点一点往前推进的手感最让人安心了。' },
      { label: '有点卡壳，刚好歇一下', reply: '卡住的时候停下来换口气反而是好事，等会儿再看说不定就通了。' },
    ],
  },
  {
    id: 'break-snack',
    tag: '桌边小记',
    text: '桌角这块黄油曲奇我留了半天都没舍得吃……你要是也在书桌前，记得稍微垫垫肚子。',
    choices: [
      { label: '确实有点饿了', reply: '快去找点小零食吧，补充点糖分待会更集中。' },
      { label: '等会儿一起收工再吃', reply: '好主意，留作今日份的小奖励也很不错。' },
    ],
  },
  {
    id: 'break-eyes',
    tag: '护眼提醒',
    text: '一直盯着屏幕或者书页，眼睛容易发干。趁着小憩把视线挪到远一点的地方吧。',
    choices: [
      { label: '看看远处的风景', reply: '窗外的色调很柔和，我也陪你一起望一会儿。' },
      { label: '闭目养神一分钟', reply: '嗯嗯，时间到了会有轻音叫我们，放心闭眼休息吧。' },
    ],
  },
  {
    id: 'break-notebook',
    tag: '创作随笔',
    text: '其实我喜欢在每轮专注结束时写一句很短的话——哪怕只是“今天光线不错”，回头翻也会觉得很暖。',
    choices: [
      { label: '待会去便签记一句', reply: '好呀，右上角的便签随时都在，只写给自己看的话最自由了。' },
      { label: '有你在对面就够啦', reply: '嘿嘿，那我也继续在桌前守着这盏灯陪你。' },
    ],
  },
  {
    id: 'break-pace',
    tag: '慢节奏',
    text: '不用把每一分钟都塞得很满，能安安静静和自己喜欢的事待在一起，就已经很厉害了。',
    choices: [
      { label: '被安慰到了', reply: '我们不赶时间，按自己的步调走就好。' },
      { label: '换个话题聊聊', reply: '' },
    ],
  },
];

export const ERI_BREAK_TOPICS: CompanionDialogue[] = [
  {
    id: 'eri-break-latte',
    tag: '中场休息',
    text: '这一轮先停在这儿吧。屏幕盯久了容易把小 bug 看成大问题，去倒杯温水或者看看楼下车流？',
    choices: [
      { label: '去接杯热饮', reply: '嗯，我这杯拿铁也刚好到了适合入口的温度。不急，等你回来再开机。' },
      { label: '先发两分钟呆', reply: '好主意。留一点空白镜头给大脑，剪辑起来才不会太赶。' },
    ],
  },
  {
    id: 'eri-break-code',
    tag: '阶段小结',
    text: '刚把一个藏得很深的边界条件修掉了，世界突然安静不少。你刚才那一段推进得还顺利吗？',
    choices: [
      { label: '推进得还不错', reply: '漂亮。这种稳稳落地的节奏，比熬通宵赶工舒服多了。' },
      { label: '有点卡住，先歇会儿', reply: '卡住说明你刚好走到关键帧了。先切去别处看两眼，回头思路自己会接上。' },
    ],
  },
  {
    id: 'eri-break-film',
    tag: '胶片闲谈',
    text: '有时候我觉得专注就像拍长镜头——不需要每一秒都有反转，只要一直开着机，就已经算留下作品了。',
    choices: [
      { label: '这个比喻很酷', reply: '桌角那台旧摄像机我一直留着，偶尔也会提醒自己别只盯着进度条。' },
      { label: '今天也算拍了一段', reply: '嗯，构图和节奏都挺稳的。等这轮休息完，我们再拍下一镜。' },
    ],
  },
  {
    id: 'eri-break-eyes',
    tag: '护眼提示',
    text: '别一直盯住高对比度屏幕啦，抬头看看窗外远处的高楼灯火，把焦距拉远一点。',
    choices: [
      { label: '望会儿窗外', reply: '这座城市远看的时候，其实比白天安静得多。' },
      { label: '闭眼歇一分钟', reply: '行，时间到了会有轻音提醒，你可以安心闭一会儿眼。' },
    ],
  },
  {
    id: 'eri-break-memo',
    tag: '随手记',
    text: '每次收尾前，我习惯把脑子里还飘着的想法随便扔进备忘里，省得休息时还在后台占内存。',
    choices: [
      { label: '去便签记一下', reply: '右上角便签随时能打开，写完就可以把进程彻底挂起休息了。' },
      { label: '脑子已经清空了', reply: '那最好不过，今晚的睡眠质量应该会感谢你。' },
    ],
  },
  {
    id: 'eri-break-pace',
    tag: '慢一点',
    text: '不用把整天都排成密密麻麻的甘特图。按自己的帧率往前走，已经很稳了。',
    choices: [
      { label: '松了口气', reply: '那就好，我们不跟谁赛跑。' },
      { label: '换个话题聊聊', reply: '' },
    ],
  },
];

export const CHAT_TOPICS: CompanionDialogue[] = [
  {
    id: 'chat-lofi',
    tag: '耳机里',
    text: '这种带一点底噪的电钢和弦真的很神奇，明明很轻，却能把外面的杂音都隔在窗外。',
  },
  {
    id: 'chat-desk',
    tag: '书桌一角',
    text: '这盆小绿植是我上个月搬来窗边的，每次抬头看见它舒展的样子，心情都会慢半拍。',
  },
  {
    id: 'chat-pen',
    tag: '随手记',
    text: '刚才翻笔记的时候发现夹着一张旧书签，上面写着“先做一点点也可以”。送给你。',
  },
  {
    id: 'chat-tea',
    tag: '热茶微凉',
    text: '杯沿的热气快散啦，刚好的温度。你在忙的时候，我也会乖乖伏案不打扰你。',
  },
  {
    id: 'chat-rain',
    tag: '窗边雨声',
    text: '雨点敲在玻璃上的时候，总觉得整个房间都变得像一个小岛，特别适合专心做点事。',
  },
  {
    id: 'chat-night',
    tag: '夜灯之下',
    text: '夜深了，台灯圈出这一小块暖光。不管今天还剩多少任务，能稳稳做完眼前这件就很好。',
  },
  {
    id: 'chat-forest',
    tag: '林间微风',
    text: '风吹过树梢的声音听着好轻快，像是在帮我们把杂念一点点吹散。',
  },
  {
    id: 'chat-fireplace',
    tag: '壁炉暖意',
    text: '听着木柴轻轻噼啪响，感觉连指尖都暖起来了。',
  },
  {
    id: 'chat-fireworks',
    tag: '夏夜花火',
    text: '远处河岸小镇的花火一朵一朵绽开，晚风里带着萤火虫的微光——五十小时的奖励真好看呢。',
  },
  {
    id: 'chat-maple-rain',
    tag: '初秋枫雨',
    text: '枫叶贴在微凉的雨窗上，室内台灯反而更显得像蜜糖一样暖。这样安静的秋天，真想多留一会儿。',
  },
  {
    id: 'chat-dawn-cloud',
    tag: '黎明云海',
    text: '玫瑰金色的云海就在窗框外面翻涌……二十一天攒下来的默契，果然藏着最美的日出。',
  },
];

export const ERI_CHAT_TOPICS: CompanionDialogue[] = [
  {
    id: 'eri-chat-urban-rain',
    tag: '雨夜高架',
    text: '高架桥上的末班电车刚滑过去，对面楼顶那块旧影院灯牌还亮着。雨夜果然最适合戴上耳机写点东西。',
  },
  {
    id: 'eri-chat-dusk-rooftop',
    tag: '天台暮幕',
    text: '对面天台支起那块白银幕的时候，整片晚霞都像电影片头。你今天想给这段专注起什么片名？',
  },
  {
    id: 'eri-chat-dawn-bay',
    tag: '海湾晨轨',
    text: '清晨的跨海轻轨和飞机拉烟把空气切得很干净。趁思路最清醒的时候，先把最难的那块啃掉吧。',
  },
  {
    id: 'eri-chat-midnight-snow',
    tag: '雪夜都会',
    text: '下雪的深夜整座城都降噪了，远处的红白塔灯还在一下下闪。不用慌，我也在这边陪你收尾。',
  },
  {
    id: 'eri-chat-keyboard',
    tag: '机械键盘',
    text: '偶尔会觉得，敲下规律的按键声和窗外雨声一样，都是某种把思绪收拢回来的节拍器。',
  },
  {
    id: 'eri-chat-camcorder',
    tag: '旧摄像机',
    text: '桌左角这台老摄像机其实很少真的开机，但放在视野里，会提醒我把普通的日常也认真对待。',
  },
  {
    id: 'eri-chat-lamp',
    tag: '蘑菇台灯',
    text: '这盏磨砂蘑菇灯的色温刚好不刺眼，深夜亮起来的时候，书桌像一座浮在半空的小岛。',
  },
  {
    id: 'eri-chat-lofi',
    tag: 'Lo-Fi 频道',
    text: '带一点磁带颗粒感的慢拍很耐听，不会抢戏，正好给手头的工作垫一层安静的底色。',
  },
  {
    id: 'eri-chat-latte',
    tag: '拿铁微温',
    text: '手边这杯拿铁快见底了，等会儿休息再续。你专心忙你的，我在旁边安静码字。',
  },
  {
    id: 'eri-chat-night',
    tag: '深夜在线',
    text: '写字楼的灯已经暗掉大半了。不管今天还剩多少待办，把眼前这一小步收干净就已经很酷了。',
  },
  {
    id: 'eri-chat-blue-harbor',
    tag: '蓝调港湾',
    text: '日落后的蓝调时刻只有短短二十分钟，冷色天光和暖色码头灯刚好抵消彼此的锋芒——很适合放慢呼吸。',
  },
  {
    id: 'eri-chat-midnight-cinema',
    tag: '午夜影院',
    text: '投影光束里的尘埃飘得很慢，整座城市像为我们包了午夜场。一百小时以后的日常，也继续稳稳拍下去吧。',
  },
  {
    id: 'eri-chat-dawn-cloud',
    tag: '云海破晓',
    text: '站在云层上面看天色一点点亮起来，视角开阔了不少。二十一天的习惯，比任何鸡汤都实在。',
  },
];

export function pickBreakDialogue(
  excludeId?: string | null,
  packId: CompanionPackId = 'xiaoyu',
): CompanionDialogue {
  const source = packId === 'eri' ? ERI_BREAK_TOPICS : BREAK_TOPICS;
  const pool = source.filter((d) => d.id !== excludeId);
  const list = pool.length > 0 ? pool : source;
  return list[Math.floor(Math.random() * list.length)] ?? source[0]!;
}

export function pickContextualChat(ctx: {
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  musicPlaying: boolean;
  packId?: CompanionPackId;
  excludeId?: string | null;
}): CompanionDialogue {
  const hour = new Date().getHours();
  const isNight =
    ctx.theme === 'night' ||
    ctx.sceneId === 'starlit-horizon' ||
    ctx.sceneId === 'urban-neon-rain' ||
    ctx.sceneId === 'midnight-snow-tower' ||
    ctx.sceneId === 'summer-fireworks-town' ||
    ctx.sceneId === 'midnight-film-skyline' ||
    hour >= 22 ||
    hour < 5;

  if (ctx.packId === 'eri') {
    const sceneSpecificIds = new Set([
      'eri-chat-urban-rain',
      'eri-chat-dusk-rooftop',
      'eri-chat-dawn-bay',
      'eri-chat-midnight-snow',
      'eri-chat-blue-harbor',
      'eri-chat-midnight-cinema',
      'eri-chat-dawn-cloud',
      'eri-chat-night',
    ]);
    const matchedSceneTopics: CompanionDialogue[] = [];
    const pushIfFound = (id: string) => {
      const hit = ERI_CHAT_TOPICS.find((d) => d.id === id);
      if (hit && !matchedSceneTopics.some((x) => x.id === hit.id)) {
        matchedSceneTopics.push(hit);
      }
    };

    if (ctx.sceneId === 'urban-neon-rain' || ctx.sceneId === 'autumn-maple-rain' || ctx.presetId === 'rain') {
      pushIfFound('eri-chat-urban-rain');
    }
    if (ctx.sceneId === 'cinema-dusk-rooftop') {
      pushIfFound('eri-chat-dusk-rooftop');
    }
    if (ctx.sceneId === 'dawn-metro-bay') {
      pushIfFound('eri-chat-dawn-bay');
    }
    if (ctx.sceneId === 'midnight-snow-tower') {
      pushIfFound('eri-chat-midnight-snow');
    }
    if (ctx.sceneId === 'blue-hour-harbor') {
      pushIfFound('eri-chat-blue-harbor');
    }
    if (ctx.sceneId === 'midnight-film-skyline') {
      pushIfFound('eri-chat-midnight-cinema');
    }
    if (ctx.sceneId === 'dawn-cloud-sea') {
      pushIfFound('eri-chat-dawn-cloud');
    }
    if (isNight) {
      pushIfFound('eri-chat-night');
    }

    const generalTopics = ERI_CHAT_TOPICS.filter((d) => {
      if (sceneSpecificIds.has(d.id)) return false;
      if (d.id === 'eri-chat-lofi' && !ctx.musicPlaying) return false;
      return true;
    });

    const eligibleScene = matchedSceneTopics.filter((d) => d.id !== ctx.excludeId);
    const eligibleGeneral = generalTopics.filter((d) => d.id !== ctx.excludeId);

    // Favor scene-matched urban commentary when available without repeating consecutively
    if (eligibleScene.length > 0 && (eligibleGeneral.length === 0 || Math.random() < 0.45)) {
      return eligibleScene[Math.floor(Math.random() * eligibleScene.length)] ?? eligibleScene[0]!;
    }

    const combined = [...eligibleScene, ...eligibleGeneral];
    const pool = combined.length > 0 ? combined : [...matchedSceneTopics, ...generalTopics];
    return pool[Math.floor(Math.random() * pool.length)] ?? ERI_CHAT_TOPICS[0]!;
  }

  const prioritized: CompanionDialogue[] = [];
  if (ctx.sceneId === 'summer-fireworks-town') {
    const fireworks = CHAT_TOPICS.find((d) => d.id === 'chat-fireworks');
    if (fireworks) prioritized.push(fireworks);
  }
  if (ctx.sceneId === 'autumn-maple-rain') {
    const maple = CHAT_TOPICS.find((d) => d.id === 'chat-maple-rain');
    if (maple) prioritized.push(maple);
  }
  if (ctx.sceneId === 'dawn-cloud-sea') {
    const dawn = CHAT_TOPICS.find((d) => d.id === 'chat-dawn-cloud');
    if (dawn) prioritized.push(dawn);
  }
  if (isNight) {
    const night = CHAT_TOPICS.find((d) => d.id === 'chat-night');
    if (night) prioritized.push(night);
  }
  if (
    ctx.presetId === 'rain' ||
    ctx.sceneId === 'window-rain' ||
    ctx.sceneId === 'urban-neon-rain' ||
    ctx.sceneId === 'autumn-maple-rain'
  ) {
    const rain = CHAT_TOPICS.find((d) => d.id === 'chat-rain');
    if (rain) prioritized.push(rain);
  }
  if (ctx.presetId === 'forest' || ctx.sceneId === 'bamboo-courtyard') {
    const forest = CHAT_TOPICS.find((d) => d.id === 'chat-forest');
    if (forest) prioritized.push(forest);
  }
  if (ctx.presetId === 'fireplace') {
    const fire = CHAT_TOPICS.find((d) => d.id === 'chat-fireplace');
    if (fire) prioritized.push(fire);
  }
  if (ctx.musicPlaying) {
    const lofi = CHAT_TOPICS.find((d) => d.id === 'chat-lofi');
    if (lofi) prioritized.push(lofi);
  }

  const xiaoyuSceneExclusive = new Set(['chat-fireworks', 'chat-maple-rain', 'chat-dawn-cloud']);
  const generalXiaoyu = CHAT_TOPICS.filter((d) => !xiaoyuSceneExclusive.has(d.id));
  const combined = [...prioritized, ...generalXiaoyu].filter(
    (d, idx, arr) => d.id !== ctx.excludeId && arr.findIndex((x) => x.id === d.id) === idx,
  );
  const pool = combined.length > 0 ? combined : generalXiaoyu;
  return pool[Math.floor(Math.random() * pool.length)] ?? CHAT_TOPICS[0]!;
}

export interface StaticDialogueClipSpec {
  packId: 'xiaoyu' | 'eri';
  clipId: string;
  text: string;
}

const ERI_FOCUS_START_LINES = [
  '这一轮开机，我在书桌这边安静陪你码完这一段。',
  '把杂念静音，先专注把眼前的这一小步落地吧。',
  '键盘就位，蘑菇灯也稳着——专心忙你的就好。',
] as const;

const XIAOYU_FOCUS_START_LINES = [
  '新的一轮开始啦，我会安安静静陪你写完这一段。',
  '调好呼吸，先把眼前的这一小步做好吧。',
  '我在书桌对面陪着你，专心忙你的就好。',
] as const;

export const EXTRA_STATIC_BUBBLE_CLIPS: StaticDialogueClipSpec[] = [
  ...XIAOYU_FOCUS_START_LINES.map((text, idx) => ({
    packId: 'xiaoyu' as const,
    clipId: `focus-start-${idx}`,
    text,
  })),
  ...ERI_FOCUS_START_LINES.map((text, idx) => ({
    packId: 'eri' as const,
    clipId: `eri-focus-start-${idx}`,
    text,
  })),
  {
    packId: 'xiaoyu',
    clipId: 'focus-complete-25',
    text: '稳稳完成了 25 分钟的专注，你今天的状态真的很棒呀。',
  },
  {
    packId: 'eri',
    clipId: 'eri-focus-complete-25',
    text: '25 分钟稳稳落袋。画面先停一帧，去倒杯水歇会儿吧。',
  },
  // Memory Echoes
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch1-0',
    text: '还记得我们第一次雨夜连线时，你说有人一起安安静静待着会安心很多——现在这盏灯还一直为你亮着呢。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch1-1',
    text: '刚开始我们说好，不知道从哪动笔时就先翻过最小的一页。回头看，你早就翻过好多页啦。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch2-1',
    text: '窗台上的橘猫刚刚又凑过去闻那只雪松香薰蜡烛了，打完哈欠还是老样子趴着替你监工。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch5-0',
    text: '十小时那次我们隔着屏幕拿热茶碰了杯。今天手边要是也有热饮，要不要再悄悄碰一下？',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch7-0',
    text: '台历旁边那只黄铜书夹我一直空着呢，等着将来夹你从远方寄回来的第一张明信片。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-ch7-1',
    text: '之前你说能安稳待在当下本身就像一场旅行，这句话我后来偷偷抄进了笔记本扉页。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'echo-xy-night-lamps',
    text: '上次深夜两盏灯一起亮着的感觉真好呀……不过今晚要是困了，别撑太晚哦。',
  },
  {
    packId: 'eri',
    clipId: 'echo-eri-ch1-0',
    text: '第一次连线就说好不要太吵的督促。安静的房间果然最省内存，咱们这节奏一直挺顺。',
  },
  {
    packId: 'eri',
    clipId: 'echo-eri-ch1-1',
    text: '那时候你问我算第几镜——现在时间轴已经拉这么长了，回头看废片率低得惊人。',
  },
  {
    packId: 'eri',
    clipId: 'echo-eri-ch2-1',
    text: '二十四帧的匀速比半夜硬冲靠谱多了。你现在这节奏，看着就像一套稳态系统。',
  },
  {
    packId: 'eri',
    clipId: 'echo-eri-ch3-0',
    text: '答应给你补拍十秒杀青空镜的旧摄像机我还充着电呢，等哪天大项目收尾记得叫我开机。',
  },
  {
    packId: 'eri',
    clipId: 'echo-eri-rain-streak',
    text: '连着三轮雨景胶片之后，我总觉得只要窗外下起雨，你的心流频道就会自动对齐。',
  },
  // Return Greetings (generic when no active To-Do title)
  {
    packId: 'xiaoyu',
    clipId: 'return-xy-day',
    text: '欢迎回来呀，刚把茶重新温了一下。不管今天忙不忙，这扇窗一直都为你留着。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'return-xy-mid',
    text: '外面辛苦啦，回到桌前先喝口温水喘口气吧。',
  },
  {
    packId: 'xiaoyu',
    clipId: 'return-xy-short',
    text: '刚去活动了一下吧？台灯还暖着呢，随时可以接着往下写。',
  },
  {
    packId: 'eri',
    clipId: 'return-eri-day',
    text: '回来啦。桌面灯光和音频通道都还稳着，今天想先推进哪一小块？',
  },
  {
    packId: 'eri',
    clipId: 'return-eri-mid',
    text: '欢迎回到工位。先缓两口气，想继续的时候点一下计时就好。',
  },
  {
    packId: 'eri',
    clipId: 'return-eri-short',
    text: '刚离开一会儿吧？窗景和BGM都没走调，接着刚才的思路往下走就行。',
  },
];

export function buildFocusStartDialogue(
  taskTitle: string | null,
  packId: CompanionPackId = 'xiaoyu',
): CompanionDialogue {
  if (packId === 'eri') {
    if (taskTitle) {
      return {
        id: `eri-focus-task-${Date.now()}`,
        tag: '连线开机',
        text: `「${taskTitle}」——好，这一镜开机了，我也在旁边同步推进。`,
      };
    }
    const idx = Math.floor(Math.random() * ERI_FOCUS_START_LINES.length);
    return {
      id: `eri-focus-${Date.now()}`,
      audioClipId: `eri-focus-start-${idx}`,
      tag: '连线开机',
      text: ERI_FOCUS_START_LINES[idx] ?? ERI_FOCUS_START_LINES[0],
    };
  }

  if (taskTitle) {
    return {
      id: `focus-task-${Date.now()}`,
      tag: '连线专注',
      text: `「${taskTitle}」这一轮，我也在桌前陪你一起推进。`,
    };
  }
  const idx = Math.floor(Math.random() * XIAOYU_FOCUS_START_LINES.length);
  return {
    id: `focus-${Date.now()}`,
    audioClipId: `focus-start-${idx}`,
    tag: '连线专注',
    text: XIAOYU_FOCUS_START_LINES[idx] ?? XIAOYU_FOCUS_START_LINES[0],
  };
}

export function buildTodoDoneDialogue(
  taskTitle: string,
  packId: CompanionPackId = 'xiaoyu',
): CompanionDialogue {
  if (packId === 'eri') {
    return {
      id: `eri-todo-done-${Date.now()}`,
      tag: '阶段落袋',
      text: `「${taskTitle}」顺利过关。干净利落，值得给自己记一笔。`,
    };
  }
  return {
    id: `todo-done-${Date.now()}`,
    tag: '完成一件小事',
    text: `「${taskTitle}」划掉啦！每完成一件都值得给自己点个头。`,
  };
}

export function buildFocusCompleteDialogue(
  minutes: number,
  taskTitle: string | null,
  packId: CompanionPackId = 'xiaoyu',
): CompanionDialogue {
  const safeMin = Math.max(1, Math.round(minutes));
  if (packId === 'eri') {
    return {
      id: `eri-focus-complete-${Date.now()}`,
      ...(!taskTitle && safeMin === 25 ? { audioClipId: 'eri-focus-complete-25' } : {}),
      tag: '一镜杀青',
      text: taskTitle
        ? `「${taskTitle}」这 ${safeMin} 分钟跑得很稳。先把肩膀放下来，喘口气再切下一镜。`
        : `${safeMin} 分钟稳稳落袋。画面先停一帧，去倒杯水歇会儿吧。`,
      triggerKind: 'focus-complete',
    };
  }
  return {
    id: `focus-complete-${Date.now()}`,
    ...(!taskTitle && safeMin === 25 ? { audioClipId: 'focus-complete-25' } : {}),
    tag: '收获番茄',
    text: taskTitle
      ? `「${taskTitle}」这 ${safeMin} 分钟辛苦啦！先放轻肩膀喝口温水吧。`
      : `稳稳完成了 ${safeMin} 分钟的专注，你今天的状态真的很棒呀。`,
    triggerKind: 'focus-complete',
  };
}

/**
 * Contextual "Common Memory Echoes" (共同记忆回响):
 * Turns saved storyChoices into subtle callbacks during regular local chats without requiring AI.
 */
export function pickMemoryEchoDialogue(ctx: {
  packId: CompanionPackId;
  storyChoices?: Record<string, Record<number, number>>;
  sceneId?: BuiltinBackgroundId;
  excludeId?: string | null;
}): CompanionDialogue | null {
  const choices = ctx.storyChoices;
  if (!choices) return null;

  const candidates: CompanionDialogue[] = [];

  if (ctx.packId === 'xiaoyu') {
    const ch1 = choices['ch1-rain-window']?.[2];
    if (ch1 === 0) {
      candidates.push({
        id: 'echo-xy-ch1-0',
        tag: '共同记忆',
        text: '还记得我们第一次雨夜连线时，你说有人一起安安静静待着会安心很多——现在这盏灯还一直为你亮着呢。',
        triggerKind: 'memory-echo',
      });
    } else if (ch1 === 1) {
      candidates.push({
        id: 'echo-xy-ch1-1',
        tag: '共同记忆',
        text: '刚开始我们说好，不知道从哪动笔时就先翻过最小的一页。回头看，你早就翻过好多页啦。',
        triggerKind: 'memory-echo',
      });
    }

    const ch2 = choices['ch-xy-02-candle']?.[2];
    if (ch2 === 1) {
      candidates.push({
        id: 'echo-xy-ch2-1',
        tag: '共同记忆',
        text: '窗台上的橘猫刚刚又凑过去闻那只雪松香薰蜡烛了，打完哈欠还是老样子趴着替你监工。',
        triggerKind: 'memory-echo',
      });
    }

    const ch5 = choices['ch-xy-05-kettle-cg']?.[3];
    if (ch5 === 0) {
      candidates.push({
        id: 'echo-xy-ch5-0',
        tag: '共同记忆',
        text: '十小时那次我们隔着屏幕拿热茶碰了杯。今天手边要是也有热饮，要不要再悄悄碰一下？',
        triggerKind: 'memory-echo',
      });
    }

    const ch7 = choices['ch-xy-07-globe-cg']?.[3];
    if (ch7 === 0) {
      candidates.push({
        id: 'echo-xy-ch7-0',
        tag: '共同记忆',
        text: '台历旁边那只黄铜书夹我一直空着呢，等着将来夹你从远方寄回来的第一张明信片。',
        triggerKind: 'memory-echo',
      });
    } else if (ch7 === 1) {
      candidates.push({
        id: 'echo-xy-ch7-1',
        tag: '共同记忆',
        text: '之前你说能安稳待在当下本身就像一场旅行，这句话我后来偷偷抄进了笔记本扉页。',
        triggerKind: 'memory-echo',
      });
    }

    if (choices['hidden-night-lamps']?.[3] !== undefined) {
      candidates.push({
        id: 'echo-xy-night-lamps',
        tag: '共同记忆',
        text: '上次深夜两盏灯一起亮着的感觉真好呀……不过今晚要是困了，别撑太晚哦。',
        triggerKind: 'memory-echo',
      });
    }
  } else {
    const eri1 = choices['eri-ch01-late-frame']?.[2];
    if (eri1 === 0) {
      candidates.push({
        id: 'echo-eri-ch1-0',
        tag: '胶片回响',
        text: '第一次连线就说好不要太吵的督促。安静的房间果然最省内存，咱们这节奏一直挺顺。',
        triggerKind: 'memory-echo',
      });
    } else if (eri1 === 1) {
      candidates.push({
        id: 'echo-eri-ch1-1',
        tag: '胶片回响',
        text: '那时候你问我算第几镜——现在时间轴已经拉这么长了，回头看废片率低得惊人。',
        triggerKind: 'memory-echo',
      });
    }

    const eri2 = choices['eri-ch02-cradle-beat']?.[2];
    if (eri2 === 1) {
      candidates.push({
        id: 'echo-eri-ch2-1',
        tag: '胶片回响',
        text: '二十四帧的匀速比半夜硬冲靠谱多了。你现在这节奏，看着就像一套稳态系统。',
        triggerKind: 'memory-echo',
      });
    }

    const eri3 = choices['eri-ch03-camera-reel']?.[2];
    if (eri3 === 0) {
      candidates.push({
        id: 'echo-eri-ch3-0',
        tag: '胶片回响',
        text: '答应给你补拍十秒杀青空镜的旧摄像机我还充着电呢，等哪天大项目收尾记得叫我开机。',
        triggerKind: 'memory-echo',
      });
    }

    if (choices['hidden-rain-streak']?.[2] !== undefined) {
      candidates.push({
        id: 'echo-eri-rain-streak',
        tag: '胶片回响',
        text: '连着三轮雨景胶片之后，我总觉得只要窗外下起雨，你的心流频道就会自动对齐。',
        triggerKind: 'memory-echo',
      });
    }
  }

  const eligible = candidates.filter((c) => c.id !== ctx.excludeId);
  if (eligible.length === 0) return null;
  return eligible[Math.floor(Math.random() * eligible.length)] ?? null;
}

/**
 * Gentle, zero-guilt time-continuity greeting when returning after being away.
 */
export function buildReturnGreetingDialogue(
  awayMs: number,
  packId: CompanionPackId = 'xiaoyu',
  activeTodoTitle?: string | null,
): CompanionDialogue | null {
  const awayMins = Math.floor(awayMs / 60_000);
  if (awayMins < 20) return null;

  const isNextDayOrLong = awayMins >= 14 * 60;
  const isMidAway = awayMins >= 2 * 60;

  if (packId === 'eri') {
    if (isNextDayOrLong) {
      return {
        id: `eri-return-day-${Date.now()}`,
        ...(!activeTodoTitle ? { audioClipId: 'return-eri-day' } : {}),
        tag: '再次同框',
        text: activeTodoTitle
          ? `回来啦。上一条待办「${activeTodoTitle}」还替你留着位，今天随时可以接上这一镜。`
          : '回来啦。桌面灯光和音频通道都还稳着，今天想先推进哪一小块？',
        triggerKind: 'return-greeting',
      };
    }
    if (isMidAway) {
      return {
        id: `eri-return-mid-${Date.now()}`,
        ...(!activeTodoTitle ? { audioClipId: 'return-eri-mid' } : {}),
        tag: '回到书桌',
        text: activeTodoTitle
          ? `外面的事忙完一段了？「${activeTodoTitle}」的进度还停在桌边，不急，坐稳了再开机。`
          : '欢迎回到工位。先缓两口气，想继续的时候点一下计时就好。',
        triggerKind: 'return-greeting',
      };
    }
    return {
      id: `eri-return-short-${Date.now()}`,
      audioClipId: 'return-eri-short',
      tag: '继续同框',
      text: '刚离开一会儿吧？窗景和BGM都没走调，接着刚才的思路往下走就行。',
      triggerKind: 'return-greeting',
    };
  }

  if (isNextDayOrLong) {
    return {
      id: `xy-return-day-${Date.now()}`,
      ...(!activeTodoTitle ? { audioClipId: 'return-xy-day' } : {}),
      tag: '窗前重逢',
      text: activeTodoTitle
        ? `欢迎回来呀。书桌上的「${activeTodoTitle}」还帮你好好留着书签，今天也按舒服的步调慢慢来吧。`
        : '欢迎回来呀，刚把茶重新温了一下。不管今天忙不忙，这扇窗一直都为你留着。',
      triggerKind: 'return-greeting',
    };
  }
  if (isMidAway) {
    return {
      id: `xy-return-mid-${Date.now()}`,
      ...(!activeTodoTitle ? { audioClipId: 'return-xy-mid' } : {}),
      tag: '欢迎回来',
      text: activeTodoTitle
        ? `回来坐会儿啦？「${activeTodoTitle}」还乖乖躺在待办栏里，准备好就一起继续吧。`
        : '外面辛苦啦，回到桌前先喝口温水喘口气吧。',
      triggerKind: 'return-greeting',
    };
  }
  return {
    id: `xy-return-short-${Date.now()}`,
    audioClipId: 'return-xy-short',
    tag: '回到窗边',
    text: '刚去活动了一下吧？台灯还暖着呢，随时可以接着往下写。',
    triggerKind: 'return-greeting',
  };
}
