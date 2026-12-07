import type { AmbiencePresetId, BuiltinBackgroundId, SpaceTheme } from '../types';

export interface DialogueChoice {
  label: string;
  reply: string;
}

export interface CompanionDialogue {
  id: string;
  tag: string;
  text: string;
  choices?: DialogueChoice[];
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
];

export function pickBreakDialogue(excludeId?: string | null): CompanionDialogue {
  const pool = BREAK_TOPICS.filter((d) => d.id !== excludeId);
  const list = pool.length > 0 ? pool : BREAK_TOPICS;
  return list[Math.floor(Math.random() * list.length)] ?? BREAK_TOPICS[0]!;
}

export function pickContextualChat(ctx: {
  theme: SpaceTheme;
  presetId: AmbiencePresetId;
  sceneId: BuiltinBackgroundId;
  musicPlaying: boolean;
  excludeId?: string | null;
}): CompanionDialogue {
  const hour = new Date().getHours();
  const isNight = ctx.theme === 'night' || ctx.sceneId === 'starlit-horizon' || hour >= 22 || hour < 5;

  const prioritized: CompanionDialogue[] = [];
  if (isNight) {
    const night = CHAT_TOPICS.find((d) => d.id === 'chat-night');
    if (night) prioritized.push(night);
  }
  if (ctx.presetId === 'rain' || ctx.sceneId === 'window-rain') {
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

  const combined = [...prioritized, ...CHAT_TOPICS].filter(
    (d, idx, arr) => d.id !== ctx.excludeId && arr.findIndex((x) => x.id === d.id) === idx,
  );
  const pool = combined.length > 0 ? combined : CHAT_TOPICS;
  return pool[Math.floor(Math.random() * pool.length)] ?? CHAT_TOPICS[0]!;
}

export function buildFocusStartDialogue(taskTitle: string | null): CompanionDialogue {
  if (taskTitle) {
    return {
      id: `focus-task-${Date.now()}`,
      tag: '连线专注',
      text: `「${taskTitle}」这一轮，我也在桌前陪你一起推进。`,
    };
  }
  const lines = [
    '新的一轮开始啦，我会安安静静陪你写完这一段。',
    '调好呼吸，先把眼前的这一小步做好吧。',
    '我在书桌对面陪着你，专心忙你的就好。',
  ];
  return {
    id: `focus-${Date.now()}`,
    tag: '连线专注',
    text: lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!,
  };
}

export function buildTodoDoneDialogue(taskTitle: string): CompanionDialogue {
  return {
    id: `todo-done-${Date.now()}`,
    tag: '完成一件小事',
    text: `「${taskTitle}」划掉啦！每完成一件都值得给自己点个头。`,
  };
}
