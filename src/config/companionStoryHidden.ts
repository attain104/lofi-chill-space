import type { StoryChapter } from './companionStory';

/**
 * 4 Condition-Triggered Hidden Story Chapters (隐藏短篇 · 4 话)
 * Mapped 1:1 to HIDDEN_MILESTONES in src/config/milestones.ts.
 */
export const HIDDEN_STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'hidden-night-lamps',
    order: 101,
    packId: 'shared',
    milestoneId: 'h-night-lamps',
    isHidden: true,
    unlockHint: '在 22:00 至次日 05:00 之间累计专注满 30 分钟触发',
    sceneBg: 'midnight-snow-tower',
    cgImage: '/art/cg/hidden-night-lamps.webp',
    title: '隐藏短篇 · 深夜守灯人',
    subtitle: '“在整座城市睡着之后，仍有两盏温柔的台灯替你留着微光。”',
    rewardText: '解锁隐藏双人 CG · 称号「深夜守灯人」',
    lines: [
      {
        speaker: '旁白',
        text: '凌晨一点的街道彻底安静下来，只有远处的便利店灯箱还泛着微白。书桌的通话窗口里，一盏黄铜暖灯与一盏磨砂蘑菇灯意外地同时亮起。',
        mood: 'night',
      },
      {
        speaker: '小屿',
        text: '咦……这么晚了，你和绘里都还没合上电脑吗？我刚准备倒一杯温牛奶，看见屏幕还亮着就悄悄连上来了。',
        mood: 'tea',
      },
      {
        speaker: '绘里',
        text: '我这边刚跑完最后一个夜间构建。倒是你，小屿，不是总劝人十一点前要远离屏幕吗？',
        mood: 'cool',
      },
      {
        speaker: '小屿',
        text: '因为知道有些人啊，非要把心里挂着的那一小件事收干净，枕头才会变得踏实。所以今晚破例，我们俩轮流替你守一会儿灯吧。',
        mood: 'smile',
        choices: [
          {
            label: '“收完眼前这一段我就去睡！”',
            replyLines: [
              {
                speaker: '绘里',
                text: '成交。给你二十五分钟收尾，时间一到我就把背景音乐调成催眠模式。',
                mood: 'smile',
              },
              {
                speaker: '小屿',
                text: '嗯，桌边的暖灯一直开着，不用慌，安安静静写完最后几行就好。',
                mood: 'tea',
              },
            ],
          },
          {
            label: '“深夜里看见两盏灯，突然一点都不孤单了。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '这就是深夜书房的魔法呀——明明隔着不同的窗景，却像坐在同一张长桌两边。',
                mood: 'smile',
              },
              {
                speaker: '绘里',
                text: '顺便提醒一句，守灯人虽然全年无休，但明天白天的你还是会感谢今晚早点休息的自己。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '一暖一冷两束灯光在画面边缘轻轻重叠。深夜并不总是孤单的代名词，有时它只是世界为你腾出的一间秘密自习室。',
        mood: 'night',
      },
    ],
  },
  {
    id: 'hidden-rain-streak',
    order: 102,
    packId: 'eri',
    milestoneId: 'h-rain-streak',
    isHidden: true,
    unlockHint: '在雨景窗外（窗畔细雨 / 霓虹雨夜 / 初秋枫雨）累计完成 3 轮目标解锁',
    sceneBg: 'urban-neon-rain',
    title: '隐藏短篇 · 雨声里的三轮胶片',
    subtitle: '“雨滴滑过玻璃的轨迹，正好替三段专注接上了转场。”',
    rewardText: '解锁隐藏称号「雨窗留声」',
    lines: [
      {
        speaker: '旁白',
        text: '窗外下着连绵的细雨，水珠沿着玻璃划出一道又一道柔和的反光。第三轮雨天专注刚刚落幕，耳机里的白噪音仍在不疾不徐地沙沙作响。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '连着三轮都在雨景里跑满目标……你对雨声的偏爱程度，快赶上我的胶片底噪了。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '其实在电影收音里，雨声是最温柔的遮罩——它把街道的喇叭、楼道的脚步、还有脑海里那些零碎的杂音全揉成同一层柔和的灰白色。三轮番茄接在一起，就像三卷拼接得天衣无缝的雨天胶片。',
        mood: 'think',
        choices: [
          {
            label: '“下雨天确实最容易进入心流。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '因为外界暂时失去了催你出门的理由。既然哪儿也不去，不如就把这片雨声留给最想做的事。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“下一轮要不要换个晴天窗景试试？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '随你。不过等哪天心里又浮躁起来，这扇雨窗随时都在声景面板里候着。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '玻璃上又有一颗水珠顺着旧痕滑落。三段被雨声妥善包裹的专注，在记忆里留下一层清冽的光泽。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'hidden-zero-interrupt',
    order: 103,
    packId: 'shared',
    milestoneId: 'h-zero-interrupt',
    isHidden: true,
    unlockHint: '完成 3 次 20 分钟以上零暂停专注，或单次 45 分钟零暂停专注解锁',
    sceneBg: 'starlit-horizon',
    title: '隐藏短篇 · 无杂音的心流频段',
    subtitle: '“当世界从耳边退去，只剩下笔尖与思绪并肩前行。”',
    rewardText: '解锁隐藏称号「澄明频段」',
    lines: [
      {
        speaker: '旁白',
        text: '整段计时一气呵成地划过终点，暂停记录栏稳稳停在数字零。收音麦里几乎听不见多余的翻动声，空气澄澈得像午夜调准了频段的收音机。',
        mood: 'calm',
      },
      {
        speaker: '小屿',
        text: '哇……刚才那一段，你竟然一次都没有按暂停，连我都屏住呼吸不敢翻书太大声呢。',
        mood: 'smile',
      },
      {
        speaker: '绘里',
        text: '零中断、零切屏。在满是小红点和弹窗的时代，能把一整段完整的时间收归自己所有，其实比想象中难得多。',
        mood: 'cool',
      },
      {
        speaker: '小屿',
        text: '这种时候心里是不是像刚擦过的玻璃窗一样透亮？不过进入深度心流也很耗精力，这会儿记得先松一松手腕和眉心哦。',
        mood: 'tea',
        choices: [
          {
            label: '“沉浸进去之后，时间过得好快。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '嗯！那是专注送给你的小礼物——把沉重的时钟变成了轻飘飘的云。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“感觉找到了自己的专属频段。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '记下今天这个状态前的准备动作：音乐、光线、和第一件小任务。下次需要进入心流，照着调频就能很快接通。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '星野在窗外无声铺展，一段没有杂音的澄明时光被稳稳收进了你的陪伴档案里。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'hidden-steady-21d',
    order: 104,
    packId: 'shared',
    milestoneId: 'h-steady-21d',
    isHidden: true,
    unlockHint: '在 21 个不同日期回到窗前专注（每日至少 1 分钟）解锁',
    sceneBg: 'dawn-cloud-sea',
    title: '隐藏短篇 · 云海破晓的约定',
    subtitle: '“二十一天不是奇迹，是你一次次推开窗门的温柔回响。”',
    rewardText: '解锁隐藏限定窗景：黎明云海',
    lines: [
      {
        speaker: '旁白',
        text: '日历上亮起第二十一个温热的印记时，窗外的夜雾忽然向两侧散开。山巅之上，一层翻涌的云海正被破晓的玫瑰金与淡琥珀色缓缓点亮。',
        mood: 'smile',
      },
      {
        speaker: '小屿',
        text: '快看窗外！这扇「黎明云海」，是我们之前偷偷约好要留给第 21 天重逢的风景。',
        mood: 'smile',
      },
      {
        speaker: '绘里',
        text: '二十一个不同的日子。这期间肯定有过下大雨懒得开工的傍晚、也有过状态平平只想草草收场的夜晚——但你每次都回来了。',
        mood: 'cool',
      },
      {
        speaker: '小屿',
        text: '有人说坚持二十一天会养成一个习惯，但我更愿意觉得，是你在这里给自己筑好了一处无论晴雨都可以安心停靠的小岛。',
        mood: 'tea',
        choices: [
          {
            label: '“这片云海，值得所有的早起和夜读。”',
            replyLines: [
              {
                speaker: '小屿',
                text: '「黎明云海」已经永久放进你的窗景收藏啦！以后每次想看日出，随时把窗帘拉开就好。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“下一个二十一天，也在窗前见。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '一言为定。云海不会跑，我们的灯也一直为你留着。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '第一缕晨光越过云层边缘，轻轻落在摊开的笔记本上。所有细水长流的日子，都在此刻连成了一片辽阔的黎明。',
        mood: 'calm',
      },
    ],
  },
];
