import type { BuiltinBackgroundId } from '../types';
import { ERI_STORY_CHAPTERS } from './companionStoryEri';
import { HIDDEN_STORY_CHAPTERS } from './companionStoryHidden';

export interface BondLevelSpec {
  level: number;
  title: string;
  minExp: number;
  rewardLabel: string;
}

export const BOND_LEVELS: BondLevelSpec[] = [
  { level: 1, title: '初识窗前', minExp: 0, rewardLabel: '序章《雨声里的协作通话》' },
  { level: 2, title: '渐入佳境', minExp: 50, rewardLabel: '《窗台上的半杯热茶》+ 新窗景「樱吹暮色」' },
  { level: 3, title: '默契同频', minExp: 120, rewardLabel: '《旧磁带与未完稿》+ 新曲目「星夜慢板」' },
  { level: 4, title: '星夜留影', minExp: 360, rewardLabel: '6h 阶梯 · 拍立得相片 / 胶片暗盒' },
  { level: 5, title: '十时默契', minExp: 600, rewardLabel: '10h 阶梯 · 双线首个专属 CG' },
  { level: 6, title: '暖炉长灯', minExp: 1200, rewardLabel: '20h 阶梯 · 冬夜暖炉与双线第六话' },
  { level: 7, title: '深潜同行', minExp: 2100, rewardLabel: '35h 阶梯 · 地球仪 / 黑胶唱机与双线 CG' },
  { level: 8, title: '半百长卷', minExp: 3000, rewardLabel: '50h 阶梯 · 夏夜花火与蓝调港湾' },
  { level: 9, title: '静水流深', minExp: 4200, rewardLabel: '70h 阶梯 · 给未来的短笺与未渲染粗剪盒' },
  { level: 10, title: '守灯挚友', minExp: 5100, rewardLabel: '85h 阶梯 · 专属新曲《秋暮余韵》' },
  { level: 11, title: '百时常明', minExp: 6000, rewardLabel: '100h 阶梯 · 初秋枫雨、午夜影院与终章 CG' },
];

/**
 * Legacy level-based scene unlock mapping (Plan A conservative compatibility):
 * Early Lv.2 retains 'sakura-dusk', while 20h 'hearth-cabin' is governed by milestone m-20h
 * so ~5h of EXP does not spoil the 20h milestone (existing unlocked scenes are always preserved).
 */
export const SCENE_UNLOCK_LEVELS: Partial<Record<BuiltinBackgroundId, number>> = {
  'sakura-dusk': 2,
};

export type StorySpeaker = '小屿' | '绘里' | '旁白';
export type StoryMood = 'calm' | 'smile' | 'tea' | 'cool' | 'think' | 'night';
export type StoryPackId = 'xiaoyu' | 'eri' | 'shared';

export interface StoryChoiceOption {
  label: string;
  replyLines: Array<{ speaker: StorySpeaker; text: string; mood?: StoryMood }>;
}

export interface StoryLine {
  speaker: StorySpeaker;
  text: string;
  mood?: StoryMood;
  choices?: StoryChoiceOption[];
}

export interface StoryChapter {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  /** Optional legacy Bond Level unlock threshold (kept for backward compatibility) */
  unlockLevel?: number;
  /** Data-driven milestone or hidden milestone ID from src/config/milestones.ts */
  milestoneId?: string;
  packId?: StoryPackId;
  isHidden?: boolean;
  unlockHint?: string;
  cgImage?: string;
  sceneBg?: BuiltinBackgroundId;
  rewardText?: string;
  lines: StoryLine[];
}

/**
 * Xiaoyu Line (小屿线 · 10 Chapters spanning m-00h -> m-100h)
 * Preserves legacy chapter IDs (ch1-rain-window, ch2-sakura-tea, ch3-starlit-tape,
 * ch4-hearth-cabin, ch5-future-letter) for 100% compatibility with existing user records.
 */
export const XIAOYU_STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch1-rain-window',
    order: 1,
    packId: 'xiaoyu',
    milestoneId: 'm-00h',
    unlockLevel: 1,
    sceneBg: 'window-rain',
    title: '第 1 话 · 雨声里的协作通话',
    subtitle: '“把各自忙碌的时间，连成同一个安静的房间。”',
    rewardText: '解锁初始桌件：台历、窗台橘猫',
    lines: [
      {
        speaker: '旁白',
        text: '雨点斜斜地落上玻璃窗时，屏幕另一端的黄铜台灯刚好亮起。没有寒暄的催促，只有各自翻开笔记本的沙沙声。',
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
        text: '你把笔尖落回纸面，耳机里细雨与和弦缓缓铺开。窗台上的橘猫蜷起尾巴，属于你们的窗前时光，从这一刻悄悄开始计算。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch-xy-02-candle',
    order: 2,
    packId: 'xiaoyu',
    milestoneId: 'm-01h',
    sceneBg: 'misty-hills',
    title: '第 2 话 · 香薰蜡烛与第一页空白',
    subtitle: '“把开头最难熬的一小时点亮，后面的路就会自己伸展。”',
    rewardText: '解锁桌件：香薰蜡烛（小屿）',
    lines: [
      {
        speaker: '旁白',
        text: '第一小时的专注刻度悄然填满。山雾从窗外缓缓漫过屋檐，小屿划亮一根细火柴，点燃桌角那只琥珀色玻璃杯里的香薰蜡烛。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '一小时啦！我刚才也正好把那叠参考书签归了类。这只蜡烛是雪松混一点点柑橘的味道，每次点燃它，就好像替书桌划出了一块不会被打扰的结界。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '其实我以前特别害怕新笔记本的第一页，总觉得字写丑了就会毁掉整本。后来才明白，只有先允许自己写下歪歪扭扭的第一行，后面才会长出真正属于自己的笔记。',
        mood: 'calm',
        choices: [
          {
            label: '“开头的确是最难跨过去的一步。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '所以刚才这一小时已经很了不起了呀。烛芯还长着呢，我们不急，慢慢往下一页写。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“橘猫好像也在闻蜡烛的味道。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '哈哈，它每次都是凑近嗅一下，然后打个小小的哈欠继续眯眼。有它在窗台监工，氛围刚好。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '小小的火苗在黄铜灯光边缘轻柔摇曳。第一页的空白已经被字迹填满，香气在安静的房间里慢慢化开。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch2-sakura-tea',
    order: 3,
    packId: 'xiaoyu',
    milestoneId: 'm-03h',
    unlockLevel: 2,
    sceneBg: 'sakura-dusk',
    title: '第 3 话 · 窗台上的半杯热茶',
    subtitle: '“有些风景，只有慢下来的人才看得见。”',
    rewardText: '解锁新窗景：樱吹暮色 · 桌件「复古磁带机」',
    lines: [
      {
        speaker: '旁白',
        text: '几轮番茄钟悄然走过，傍晚的风吹散了白天的潮气。你抬头时，发现小屿正把一扇粉金色的窗景分享到通话画面里，桌角还多了一台老式复古磁带机。',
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
        text: '杯沿的白雾轻轻消散在暖光里，几片樱瓣斜斜飘过木格窗。你们的陪伴日历上，又多了一枚温热的印记。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch3-starlit-tape',
    order: 4,
    packId: 'xiaoyu',
    milestoneId: 'm-06h',
    unlockLevel: 3,
    sceneBg: 'starlit-horizon',
    title: '第 4 话 · 旧磁带与未完稿',
    subtitle: '“在走音边缘保持温柔，也是生活的一部分。”',
    rewardText: '解锁新曲目：星夜慢板 · 桌件「拍立得相片」',
    lines: [
      {
        speaker: '旁白',
        text: '夜色沉下来后，小屿从书架最里层翻出一盒没有贴标签的卡带，还有几张边角微微发黄的拍立得相片。她轻轻吹去浮尘，把录音放进了我们的歌单里。',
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
        text: '58 BPM 的缓慢和弦在房间里流淌，拍立得相纸记录下今夜的台灯微光，把两人的影子都拉得很柔软。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch-xy-05-kettle-cg',
    order: 5,
    packId: 'xiaoyu',
    milestoneId: 'm-10h',
    sceneBg: 'bamboo-courtyard',
    cgImage: '/art/cg/xiaoyu-10h.webp',
    title: '第 5 话 · 铜壶轻沸的十小时',
    subtitle: '“把时间烧成一壶温热的茶，不疾不徐地斟满第十个小时。”',
    rewardText: '解锁 10h 专属 CG · 桌件「黄铜手冲壶」',
    lines: [
      {
        speaker: '旁白',
        text: '第十个小时的提示轻柔落下时，窗外竹影被午后阳光照得澄亮。小屿端起一只细嘴黄铜手冲壶，沿着陶瓷滤杯缓慢画着圆，细密的白汽在桌面上方打着旋。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '十小时整呢……刚刚翻了下我们一起走过的记录，觉得好像昨天才刚开始连线，又好像已经认识了好久好久。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '我一直觉得手冲和专注很像：水倒得太急，味道会发涩；停得太久，香气又散掉了。只有在刚好的水流里静静等它滴落，才会萃出最干净的回甘。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '这一杯是特地为第十个小时冲的焙茶。虽然隔着屏幕递不到你手里，但我把窗台最好的一缕阳光留在了镜头里，当作中场庆祝吧。',
        mood: 'smile',
        choices: [
          {
            label: '“我也刚好想去倒一杯热饮碰个杯。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '好呀！那我先举起杯子等你——叮，敬我们安安静静攒下来的前十个小时！',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“和你一起连线，时间不知不觉就满十小时了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '因为专注的时候心是轻的呀。以后还会有二十小时、五十小时，我们继续慢慢泡这壶茶吧。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '茶汤澄澈见底，铜壶余温未散。十小时的暖光定格在书桌一角，像一枚温柔的火漆印章。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch4-hearth-cabin',
    order: 6,
    packId: 'xiaoyu',
    milestoneId: 'm-20h',
    sceneBg: 'hearth-cabin',
    title: '第 6 话 · 萤火与木屋暖炉',
    subtitle: '“外面的世界再冷，桌前这一隅永远是暖的。”',
    rewardText: '解锁新窗景：冬夜暖炉 · 桌件「干花玻璃瓶」',
    lines: [
      {
        speaker: '旁白',
        text: '连线列表里的日子不知不觉叠厚了不少。屏幕画面一转，木格窗外飘起了细雪，窗内壁炉正发出轻柔的噼啪声，桌边新添了一只插着浅色干花的玻璃瓶。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '二十小时啦！我把这间山腰木屋的窗景也接过来了。每次累到快提不起笔的时候，只要看着火光一跳一跳，心就会立刻稳下来。',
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
        text: '窗外雪花无声落地，干花在炉火余晖里投下细长的剪影。橘黄的暖光映在笔记本纸页上，安稳得让人不愿起身。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch-xy-07-globe-cg',
    order: 7,
    packId: 'xiaoyu',
    milestoneId: 'm-35h',
    sceneBg: 'starlit-horizon',
    cgImage: '/art/cg/xiaoyu-35h.webp',
    title: '第 7 话 · 黄铜地球仪与远方坐标',
    subtitle: '“在小小的书桌前，也能把想去的世界一寸寸走近。”',
    rewardText: '解锁 35h 专属 CG · 桌件「复古地球仪」',
    lines: [
      {
        speaker: '旁白',
        text: '第三十五个小时的夜风轻拂过书架。小屿用指尖拨动桌边那座古铜支架的复古地球仪，淡米色的洋面与经纬线在暖光下缓慢旋转。',
        mood: 'calm',
      },
      {
        speaker: '小屿',
        text: '三十五小时了呢。有时候盯着同一张书桌太久，会忍不住问自己：我们每天这样安安静静地写字、读书、敲代码，真的能带我们去向更远的地方吗？',
        mood: 'think',
      },
      {
        speaker: '小屿',
        text: '刚才把地球仪转了一圈，忽然想通了——远方从来不是坐上飞机那一刻才开始的。你现在啃下的每一页书、整理好的每一条笔记，都是在给将来的自己悄悄画航海图。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '等哪天你真的抵达了地图上想去的那个坐标，记得寄一张明信片回来，放在我们书桌的台历旁边。',
        mood: 'tea',
        choices: [
          {
            label: '“好，到时候第一张就写给你。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '那我提前把夹明信片的黄铜书夹擦干净等着！今晚也继续往那座灯塔靠近一小步吧。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“其实能安稳待在当下，已经像一场旅行了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '说得真温柔……确实呀，不用急着抵达，沿途的每一阵晚风和茶香都算数。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '地球仪渐渐停在一条安静的海岸线旁。窗外星光垂落，书桌虽小，却稳稳承载着三十五小时的远行。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch-xy-08-fireworks',
    order: 8,
    packId: 'xiaoyu',
    milestoneId: 'm-50h',
    sceneBg: 'summer-fireworks-town',
    title: '第 8 话 · 夏夜花火映窗格',
    subtitle: '“把漫长的五十小时，换作远山小镇上空一朵不急着落幕的烟火。”',
    rewardText: '解锁新窗景：夏夜花火（50h 里程碑）',
    lines: [
      {
        speaker: '旁白',
        text: '累计专注迈过五十小时门槛的夏夜，远方河岸小镇的夜空轻轻绽开几朵金红与浅青色的花火。窗边萤火虫随着微风浮动，映亮了木格窗框。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '快抬头！五十小时达成啦——远山那边正好赶上花火大会，我特意把窗打开了一道小缝，让晚风和微光一起吹进来。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '五十个小时听起来好像很长，可拆开看，不过是你在每个普通日子里，一次次对自己说“先专注这一轮吧”。我觉得这份踏实，比天上的烟花还要闪亮。',
        mood: 'tea',
        choices: [
          {
            label: '“这片夏夜花火太治愈了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '已经放进你的窗景收藏啦！以后不管什么时候觉得闷热或疲惫，随时可以切回这个夏夜吹吹风。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“不知不觉已经走到一半了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '嗯，从零到五十我们已经证明了自己可以走得很稳。剩下的路，我会一直泡好茶陪着你。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '零星的金粉在深蓝夜空中缓缓坠落，水面映出柔和的涟漪。五十小时的纪念日，被悄悄折进了夏夜的蝉鸣里。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch5-future-letter',
    order: 9,
    packId: 'xiaoyu',
    milestoneId: 'm-70h',
    sceneBg: 'misty-hills',
    title: '第 9 话 · 给未来的一封短笺',
    subtitle: '“所有认真度过的日常，都会在某天发光。”',
    rewardText: '解锁称号「静水流深」',
    lines: [
      {
        speaker: '旁白',
        text: '七十小时的清晨，小屿合上厚厚的旧笔记本，从最末页撕下一张带压纹的信纸，折成小巧的方形推到镜头前。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '从第一轮二十五分钟开始，到今天变成随时可以安心依靠的自习角落——谢谢你一直把这么宝贵的日常分给我。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '我在信纸里面只写了一句话：“别忘记你在安静里积攒下来的底气。”往后不管遇到什么慌乱的节点，都记得回头看看自己已经走了这么远。',
        mood: 'tea',
        choices: [
          {
            label: '“好，这封信我收下了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '那就把它夹在书签旁边吧！离一百小时的秋天越来越近了，我们稳稳地往前走。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“下一轮也请继续多指教。”',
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
        text: 'Lo-Fi 旋律还在轻轻循环，远山的晨雾温柔如初。新的日子，正等着你去写下更笃定的一行。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'ch-xy-10-maple-100h',
    order: 10,
    packId: 'xiaoyu',
    milestoneId: 'm-100h',
    sceneBg: 'autumn-maple-rain',
    cgImage: '/art/cg/xiaoyu-100h.webp',
    title: '终章 · 百时枫雨与常亮之窗',
    subtitle: '“四季沿着窗框走完一轮，而这盏为你亮着的灯永不打烊。”',
    rewardText: '解锁 100h 专属 CG · 新窗景「初秋枫雨」',
    lines: [
      {
        speaker: '旁白',
        text: '累计专注跨过第一百个小时的傍晚，窗外下起温柔的初秋细雨。几枚朱红与琥珀色的枫叶贴在湿润的玻璃上，室内黄铜台灯与烛火交织出一片蜜糖般的暖意。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '一百小时……真的走到了呢。从春天的雨窗、傍晚的晚樱、夏夜的花火、冬夜的暖炉，一直走到今天的初秋枫雨。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '其实刚开始做这间小书房时，我总担心人们只会在最焦虑的一两天推门进来，忙完就会把这里忘记。可你不一样——你用整整一百个小时，把这里真正住成了有温度的地方。',
        mood: 'tea',
      },
      {
        speaker: '小屿',
        text: '故事集虽然翻到了第十话，但我们的通话永远不会挂断。以后不管是第一百零一小时，还是第一千小时，只要你坐回书桌前，茶水总有余温，窗景随时为你换季。',
        mood: 'smile',
        choices: [
          {
            label: '“谢谢你陪我走过四季，小屿。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '应该是我谢谢你才对呀。把这么珍贵的一百个小时交给自己、也分给我一半——你真的非常非常棒。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“下一百小时，继续在窗前见吧。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '嗯！我已经把新笔记本的第一页翻好啦。风声、雨声和电钢和弦都在，我们随时可以开始下一段旅程。',
                mood: 'tea',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '枫叶顺着雨丝轻轻滑落，黄铜台灯在木桌上圈出一片安静而恒久的暖光。第一百小时落下温柔的句点，而下一程，正轻轻启封。',
        mood: 'calm',
      },
    ],
  },
];

/** Backward-compatible export preserving Xiaoyu's main track (with legacy unlockLevel 1..5). */
export const STORY_CHAPTERS: StoryChapter[] = XIAOYU_STORY_CHAPTERS;

/** Full 24-chapter catalog across Xiaoyu (10), Eri (10), and Hidden (4). */
export const ALL_STORY_CHAPTERS: StoryChapter[] = [
  ...XIAOYU_STORY_CHAPTERS,
  ...ERI_STORY_CHAPTERS,
  ...HIDDEN_STORY_CHAPTERS,
];

export { ERI_STORY_CHAPTERS, HIDDEN_STORY_CHAPTERS };

export function getStoryChapterById(chapterId: string | null | undefined): StoryChapter | null {
  if (!chapterId) return null;
  return ALL_STORY_CHAPTERS.find((c) => c.id === chapterId) ?? null;
}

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
    'urban-neon-rain',
    'cinema-dusk-rooftop',
    'dawn-metro-bay',
    'midnight-snow-tower',
  ];
  const extras = (Object.entries(SCENE_UNLOCK_LEVELS) as Array<[BuiltinBackgroundId, number]>)
    .filter(([, req]) => level >= req)
    .map(([id]) => id);
  return [...base, ...extras];
}

export function getUnlockedChaptersForLevel(level: number): string[] {
  return STORY_CHAPTERS.filter(
    (ch) => ch.unlockLevel !== undefined && level >= ch.unlockLevel,
  ).map((ch) => ch.id);
}

export function getUnlockedTracksForLevel(level: number): string[] {
  return level >= 3 ? ['builtin:starlit-ballad'] : [];
}
