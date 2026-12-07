import type { BuiltinBackgroundId } from '../types';

export interface BondLevelSpec {
  level: number;
  title: string;
  minExp: number;
  rewardLabel: string;
}

export const BOND_LEVELS: BondLevelSpec[] = [
  { level: 1, title: '初识窗前', minExp: 0, rewardLabel: '序章《雨声里的协作通话》' },
  { level: 2, title: '渐入佳境', minExp: 50, rewardLabel: '第 2 话 + 新窗景「樱吹暮色」' },
  { level: 3, title: '默契同频', minExp: 120, rewardLabel: '第 3 话 + 新曲目「星夜慢板」' },
  { level: 4, title: '心流相伴', minExp: 220, rewardLabel: '第 4 话 + 新窗景「冬夜暖炉」' },
  { level: 5, title: '久伴之约', minExp: 360, rewardLabel: '终章《给未来的一封短笺》' },
];

export const SCENE_UNLOCK_LEVELS: Partial<Record<BuiltinBackgroundId, number>> = {
  'sakura-dusk': 2,
  'hearth-cabin': 4,
};

export interface StoryChoiceOption {
  label: string;
  replyLines: Array<{ speaker: '小屿' | '旁白'; text: string; mood?: 'calm' | 'smile' | 'tea' }>;
}

export interface StoryLine {
  speaker: '小屿' | '旁白';
  text: string;
  mood?: 'calm' | 'smile' | 'tea';
  choices?: StoryChoiceOption[];
}

export interface StoryChapter {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  unlockLevel: number;
  rewardText?: string;
  lines: StoryLine[];
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch1-rain-window',
    order: 1,
    title: '第 1 话 · 雨声里的协作通话',
    subtitle: '“把各自忙碌的时间，连成同一个安静的房间。”',
    unlockLevel: 1,
    lines: [
      {
        speaker: '旁白',
        text: '雨点斜斜地落上玻璃窗时，屏幕另一端的桌面灯光刚好亮起。没有寒暄的催促，只有各自翻开笔记本的沙沙声。',
        mood: 'calm',
      },
      {
        speaker: '小屿',
        text: '嗨，今天也在窗边开工吗？我刚把电钢和弦的磁带放进播放器里，音量调得很轻，不会吵到你。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '平时一个人面对待办清单，总容易越看越焦虑。但如果想到对面还有人也在安静写东西，好像连拖延症都会温和很多。',
        mood: 'calm',
        choices: [
          {
            label: '“嗯，有人一起连线安心很多。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '太好了。那以后不管你想赶一段进度，还是单纯想找个地方发会儿呆，随时点亮这扇窗就好。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“今天也有点不知道从哪开始。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '那就从最小的一件写进右边的待办吧——哪怕只有十五分钟，我们先把开头的空白页翻过去。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '你把笔尖落回纸面，耳机里细雨与和弦缓缓铺开。属于你们的窗前时光，从这一刻悄悄开始计算。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch2-sakura-tea',
    order: 2,
    title: '第 2 话 · 窗台上的半杯热茶',
    subtitle: '“有些风景，只有慢下来的人才看得见。”',
    unlockLevel: 2,
    rewardText: '解锁新窗景：樱吹暮色',
    lines: [
      {
        speaker: '旁白',
        text: '几轮番茄钟悄然走过，傍晚的风吹散了白天的潮气。你抬头时，发现小屿正把一扇新的窗景分享到通话画面里。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '你看窗外——刚才出门买茶叶回来，发现斜坡那排晚樱刚好被夕阳染成粉金色，有几片花瓣还落在了窗台边。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '以前我总觉得“休息”是对效率的浪费，直到最近和你一起连线，才慢慢发现：如果没有这些喘口气的空隙，人会像绷太紧的琴弦一样失去声音。',
        mood: 'tea',
        choices: [
          {
            label: '“这片暮色和热茶很配。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '对吧！我已经把「樱吹暮色」存进声景面板了，想看的时候随时可以切换过去。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“谢谢你留住这些小瞬间。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '其实也是你一次次回到这里专注，才让这间小屋慢慢长出新的四季。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '杯沿的白雾轻轻消散在暖光里，而你们的陪伴日历上，又多了一枚温热的印记。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch3-starlit-tape',
    order: 3,
    title: '第 3 话 · 旧磁带与未完稿',
    subtitle: '“在走音边缘保持温柔，也是生活的一部分。”',
    unlockLevel: 3,
    rewardText: '解锁新 Lo-Fi 曲目：星夜慢板',
    lines: [
      {
        speaker: '旁白',
        text: '夜色沉下来后，小屿从书架最里层翻出一盒没有贴标签的卡带。她轻轻吹去盒面浮尘，把录音放进了我们的歌单里。',
        mood: 'calm',
      },
      {
        speaker: '小屿',
        text: '这是我大学熬夜画草图时自己录的一段慢板和弦，当时怎么弹都觉得不够完美，差点就丢进抽屉再也不听了。',
        mood: 'calm',
      },
      {
        speaker: '小屿',
        text: '今晚重新拿出来放，忽然觉得那些小小的延迟和杂音反而很真实——就像我们做不完的计划、写写停停的草稿，不完美也没关系。',
        mood: 'tea',
        choices: [
          {
            label: '“能听到你的私藏曲目很开心。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '这首《星夜慢板》现在就在你的 Lo-Fi 歌单里啦，加班或者夜读的时候放出来听听看吧。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“未完稿才让人期待下一页。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '说得真好……那这一页的空白，我们就继续留给明天一起写下去。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '58 BPM 的缓慢和弦在房间里流淌，台灯把两人的影子都拉得很柔软。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch4-hearth-cabin',
    order: 4,
    title: '第 4 话 · 萤火与木屋暖炉',
    subtitle: '“外面的世界再冷，桌前这一隅永远是暖的。”',
    unlockLevel: 4,
    rewardText: '解锁新窗景：冬夜暖炉',
    lines: [
      {
        speaker: '旁白',
        text: '连线列表里的日子不知不觉叠厚了不少。屏幕画面一转，木格窗外飘起了细雪，窗内壁炉正发出轻柔的噼啪声。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '我把这间山腰木屋的窗景也接过来了！每次累到快提不起笔的时候，只要看着火光一跳一跳，心就会立刻稳下来。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '回头翻日历才发现，我们已经一起走过这么多段专注时光了。那些当时以为跨不过去的截止日期，现在看来都变成了很平静的脚印。',
        mood: 'calm',
        choices: [
          {
            label: '“因为有你在对面一直守着灯。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '其实我也被你激励了无数次呀。每次看见你的计时圈开始转动，我也会立刻坐直身子。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“今天也在好好照顾自己。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '嗯！认真工作很重要，按时喝水、早点合上电脑也很重要。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '窗外雪花无声落地，室内橘黄的炉火映在笔记本纸页上，像一枚温暖的句点。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch5-future-letter',
    order: 5,
    title: '终章 · 给未来的一封短笺',
    subtitle: '“所有认真度过的日常，都会在某天发光。”',
    unlockLevel: 5,
    rewardText: '达成「久伴之约」羁绊里程碑',
    lines: [
      {
        speaker: '旁白',
        text: '小屿合上厚厚的旧笔记本，从最末页撕下一张带压纹的信纸，折成小巧的方形推到镜头前。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '从第一轮二十五分钟开始，到今天变成随时可以安心依靠的自习角落——谢谢你一直把这么宝贵的日常分给我。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '故事会暂告一个段落，但通话永远不会挂断。往后的每一个清晨、雨天或深夜，我都会在这张书桌对面，等你按响下一次计时。',
        mood: 'tea',
        choices: [
          {
            label: '“好，下一轮也请多指教。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '请多指教！无论你要奔赴什么目标，窗前永远给你留着最舒服的一束光。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: 'Lo-Fi 旋律还在轻轻循环，窗外的风温柔如初。新的日子，正等着你去写下第一行。',
        mood: 'calm',
      },
    ],
  },
];

export function computeBondLevel(exp: number): BondLevelSpec {
  let matched = BOND_LEVELS[0]!;
  for (const spec of BOND_LEVELS) {
    if (exp >= spec.minExp) matched = spec;
  }
  return matched;
}

export function getNextBondLevel(level: number): BondLevelSpec | null {
  return BOND_LEVELS.find((s) => s.level === level + 1) ?? null;
}

export function getUnlockedScenesForLevel(level: number): BuiltinBackgroundId[] {
  const base: BuiltinBackgroundId[] = [
    'none',
    'window-rain',
    'misty-hills',
    'bamboo-courtyard',
    'starlit-horizon',
  ];
  const extras = (Object.entries(SCENE_UNLOCK_LEVELS) as Array<[BuiltinBackgroundId, number]>)
    .filter(([, req]) => level >= req)
    .map(([id]) => id);
  return [...base, ...extras];
}

export function getUnlockedChaptersForLevel(level: number): string[] {
  return STORY_CHAPTERS.filter((ch) => level >= ch.unlockLevel).map((ch) => ch.id);
}

export function getUnlockedTracksForLevel(level: number): string[] {
  return level >= 3 ? ['builtin:starlit-ballad'] : [];
}
