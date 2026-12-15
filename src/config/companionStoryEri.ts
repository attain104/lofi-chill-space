import type { StoryChapter } from './companionStory';

/**
 * Eri Line (绘里线 · 10 Chapters spanning m-00h -> m-100h)
 * Voice: cool, rational, dry-humored, poetic film/editing/code sensibility (Goodbye Eri spirit).
 */
export const ERI_STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'eri-ch01-late-frame',
    order: 1,
    packId: 'eri',
    milestoneId: 'm-00h',
    sceneBg: 'urban-neon-rain',
    title: '第 1 话 · 零点前的空镜',
    subtitle: '“把焦距对准眼前这一帧，剩下的交给时间轴。”',
    rewardText: '解锁初始桌件：翻页时钟、窗边黑猫',
    lines: [
      {
        speaker: '旁白',
        text: '雨丝斜切过落地窗外的玻璃幕墙，高架桥上的电车滑出一道短暂的暖白尾灯。屏幕另一端，绘里调低了蘑菇台灯的色温，机械键盘发出一声干脆的回车。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '音频正常，画面没掉帧。行，算开机了。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '先说好，我不擅长那种“今天也要元气满满”的开场白。我这边赶着把一版剪辑脚本和接口日志收干净，你做你的，连线只是给彼此留个安静的同框。',
        mood: 'calm',
        choices: [
          {
            label: '“刚好，我也不太适应太热闹的督促。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '那频率对上了。安静的房间最省内存，你把待办敲进右边，我们各干各的，顺便比比谁先收尾。',
                mood: 'cool',
              },
            ],
          },
          {
            label: '“这算是你的第几镜？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '不算废片的话，算第一镜吧。拍长镜头最怕开头就想好结局，先让进度条动起来再说。',
                mood: 'think',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '窗边黑猫慢悠悠甩了甩尾巴，翻页时钟在整点轻脆地翻过一页。霓虹雨夜里，两个不同地址的桌面被同一段低速节拍连在了一起。',
        mood: 'night',
      },
    ],
  },
  {
    id: 'eri-ch02-cradle-beat',
    order: 2,
    packId: 'eri',
    milestoneId: 'm-01h',
    sceneBg: 'urban-neon-rain',
    title: '第 2 话 · 牛顿摆与固定帧率',
    subtitle: '“稳定的节奏，比一时兴起的冲刺更接近完成。”',
    rewardText: '解锁桌件：牛顿摆（绘里）',
    lines: [
      {
        speaker: '旁白',
        text: '累计第一小时落定的时候，绘里从显示器旁的纸盒里取出了一座细钢丝牛顿摆。她用指尖拨动最外侧的钢珠，金属轻碰的声音像节拍器一样规律。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '一小时了。比我预估的安静得多，你居然真没在中间切出去刷无关网页。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '以前我剪片子总喜欢靠熬夜硬顶，觉得灵感都是半夜三点炸出来的。后来回看工程文件才发现，那些真正能留进成片的镜头，全是在这种波澜不惊的一小时里一帧帧磨出来的。',
        mood: 'think',
        choices: [
          {
            label: '“牛顿摆的声音意外地很催眠。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '那是动量守恒，不是催眠。你要是困了，等这轮番茄响完再去冲咖啡，别在我镜头里睡着。',
                mood: 'cool',
              },
            ],
          },
          {
            label: '“保持 24 帧的匀速确实更轻松。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '嗯，电影只要每秒二十四格就能骗过眼睛。专注也一样，不需要每一分钟都惊天动地。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '钢珠碰撞的振幅渐渐衰减，桌面重回柔和的键盘声。第一小时的刻度，像一条干净的参考线落在了时间轴上。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch03-camera-reel',
    order: 3,
    packId: 'eri',
    milestoneId: 'm-03h',
    sceneBg: 'cinema-dusk-rooftop',
    title: '第 3 话 · 坏掉取景器的老机器',
    subtitle: '“有些画面不用回放，记住当时的光线就够了。”',
    rewardText: '解锁桌件：旧摄像机（绘里）',
    lines: [
      {
        speaker: '旁白',
        text: '傍晚的橘红色落霞爬上对面天台的白色银幕。绘里把一台漆面磨出金属底色的旧手持摄像机摆回书桌左角，镜头盖半掩着。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '这台机器的取景器前年就花屏了，拍出来的素材边缘总会自带一圈暗角和杂讯。按理说早就该进回收箱。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '但我还是留着它。偶尔工作卡壳、代码报错或者台本写不下去，看它一眼就会想起来——如果把今天这一段也剪进人生的纪录片里，我总不能全是叹气和关窗口的画面吧。',
        mood: 'think',
        choices: [
          {
            label: '“带暗角的素材其实更有胶片味。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '行，嘴挺会夸。哪天等你真把大项目收工了，我就用它给你补拍一段十秒的杀青空镜——画质烂不许嫌弃。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“所以你现在也在记录这段日常？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '没有开机，只是把镜头朝向窗外。有些片段放在脑海里剪辑，比存进硬盘安全。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '天台银幕的余晖一点点沉进暮蓝色里。旧摄像机的红色待机灯没有亮，但桌角多了一份安静的分量。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch04-film-canister',
    order: 4,
    packId: 'eri',
    milestoneId: 'm-06h',
    sceneBg: 'dawn-metro-bay',
    title: '第 4 话 · 未显影的 35mm 暗盒',
    subtitle: '“在结果显影之前，耐心本身就是药水。”',
    rewardText: '解锁桌件：胶片暗盒（绘里）· 曲目「星夜慢板」',
    lines: [
      {
        speaker: '旁白',
        text: '清晨的海湾轻轨穿过淡青色雾气，远天留下一道细长的飞机尾迹。绘里用指腹转着一只银灰色的 35mm 金属暗盒，里面还卷着半卷未送去冲洗的胶片。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '六小时。换成胶片的话，差不多够拍完三部短片，还不算废片率。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '数码时代最坏的毛病，是拍完一秒就想立刻回看直方图、立刻要正反馈。可很多真正值钱的事——写完一个模块、读透一本书、改掉坏习惯——都像这卷暗盒里的底片，在显影液起作用前，你什么也看不见。',
        mood: 'think',
        choices: [
          {
            label: '“看不见进度时，确实最容易怀疑自己。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '正常。怀疑的时候别急着拆暗盒曝光，把计时器按下去，再多给它二十五分钟。时间比焦虑诚实得多。',
                mood: 'cool',
              },
            ],
          },
          {
            label: '“那这卷底片里拍了什么？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '大多是下班路上亮着灯的便利店、跨海电车，还有……大概有两三张是雨天从这扇窗拍出去的雾。等哪天凑满三十六张再去洗。',
                mood: 'calm',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '金属暗盒被轻轻放回笔筒旁。耳机里换上了慢速的《星夜慢板》，海湾上的第一班车正好驶出视野。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch05-rooftop-handheld',
    order: 5,
    packId: 'eri',
    milestoneId: 'm-10h',
    sceneBg: 'cinema-dusk-rooftop',
    cgImage: '/art/cg/eri-10h.webp',
    title: '第 5 话 · 十小时的像素与天台风',
    subtitle: '“在十小时的节点上，允许剧情插播一段没有目的的过场。”',
    rewardText: '解锁 10h 专属 CG · 桌件「像素掌机」',
    lines: [
      {
        speaker: '旁白',
        text: '累计专注跨过第十个小时的那晚，绘里没有立刻切去下一段文档。她合上笔记本一半屏幕，摸出那台透明外壳的旧掌机，靠在椅背上吹着傍晚溜进窗缝的风。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '十小时整。按电影院的排片算，咱俩已经安静地连着看了五部长片，中间连爆米花都没打翻过。',
        mood: 'smile',
      },
      {
        speaker: '绘里',
        text: '我以前总觉得，只有把整张日程表塞到严丝合缝才算“自律”。但刚才突然意识到，一部片子如果从头到尾全是高潮、没有一秒停顿的过场镜头，观众只会先累死。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '这台掌机里还存着我高中通关到一半的像素 RPG，存档时间停在一个很无聊的小镇旅馆里。今天算十小时中场休息，我先替你把这一段空白留出来。',
        mood: 'cool',
        choices: [
          {
            label: '“居然能看到绘里主动摸鱼。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '纠正一下，这叫“有计划的缓冲帧”，不是摸鱼。你也可以趁这五分钟去伸展一下脊椎，不然下一段效率掉帧别怪我没提醒。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“谢谢你陪我熬过前十个小时。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '……别说得像杀青感言一样。十小时才刚过片头字幕，后面的主线还长着呢。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '暮色把天台远处的广告牌映成柔和的琥珀色。掌机屏幕微弱的蓝光映在她镜片边缘，连风声都像是被剪得刚刚好。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch06-glass-sand',
    order: 6,
    packId: 'eri',
    milestoneId: 'm-20h',
    sceneBg: 'midnight-snow-tower',
    title: '第 6 话 · 沙漏与不赶进度的剪辑室',
    subtitle: '“把时间从数字变成细沙，焦虑就会轻一半。”',
    rewardText: '解锁桌件：玻璃沙漏（绘里）',
    lines: [
      {
        speaker: '旁白',
        text: '深夜的都市落起无声的雪，远处电视塔的红色航标灯有节奏地明灭。绘里把一只细腰玻璃沙漏倒扣在键盘上方，银白色细沙缓缓坠落。',
        mood: 'night',
      },
      {
        speaker: '绘里',
        text: '二十小时了。刚才顺手查了眼系统记录，你的暂停次数比最开始少了将近一半。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '有时候一直盯着电子倒计时跳秒，反而容易心跳加速——像拆弹倒数一样。换成沙漏就好很多，你只知道时间在往下流，但不需要精确到第零点几秒去和它较劲。',
        mood: 'think',
        choices: [
          {
            label: '“确实，电子秒表看久了会紧张。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '那就少抬头看角落的数字。把眼睛放回手里的事情上，真到点的时候，我这边会响轻音叫你。',
                mood: 'calm',
              },
            ],
          },
          {
            label: '“你在雪夜里看起来比平时更安静。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '下雪天整座城的底噪会自动低六个分贝。这种免费的环境降噪，不用来干点正事太可惜了。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '细沙落尽时没有发出任何警报，只堆起一座极小的白色圆锥。窗外雪花穿过塔灯的微光，静静落在城市屋顶上。',
        mood: 'night',
      },
    ],
  },
  {
    id: 'eri-ch07-vinyl-cut',
    order: 7,
    packId: 'eri',
    milestoneId: 'm-35h',
    sceneBg: 'midnight-snow-tower',
    cgImage: '/art/cg/eri-35h.webp',
    title: '第 7 话 · 三十五小时的唱针底噪',
    subtitle: '“完美主义往往让人停在第一版，而持续输出会带你走向完整。”',
    rewardText: '解锁 35h 专属 CG · 桌件「黑胶唱机」',
    lines: [
      {
        speaker: '旁白',
        text: '三十五小时的深夜，绘里把唱臂稳稳落在黑色唱片的外圈。轻微的静电噼啪声之后，一段微哑的午夜爵士钢琴在房间里铺开。',
        mood: 'night',
      },
      {
        speaker: '绘里',
        text: '说实话，最开始把这台二手唱机搬回来时，我觉得自己有点矫情——明明数字无损音频更干净、零底噪。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '直到上周重剪一部拖了半年的片子，我才明白无损和真实是两回事。我以前总想等“状态百分百完美”再开机，结果硬盘里塞满了一堆命名成 final_v12_真正最终版 的半成品。',
        mood: 'think',
      },
      {
        speaker: '绘里',
        text: '但你这三十五小时不一样。我看着你有时候状态极好，有时候明显很累、只推完了一小行待办，可你第二天还是会准时点亮这扇窗。带点颗粒感也照样往前滚——这比完美厉害多了。',
        mood: 'calm',
        choices: [
          {
            label: '“这算是绘里式的高评价吗？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '你可以截图保存，我平时很少给这么高的评分。拿铁快凉了，趁热喝一口继续吧。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“那你的那部片子剪完了吗？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '昨天凌晨导出成片了。最后没有加夸张的爆炸特效，就留了一段雨夜写字楼亮灯的长镜头。……有一点点受了你的影响。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '唱盘以 33⅓ 转每分钟的恒定速度旋转。在三十五小时的刻度线上，两张书桌之间不再需要多余的解释，就能读懂彼此的沉默。',
        mood: 'night',
      },
    ],
  },
  {
    id: 'eri-ch08-blue-harbor',
    order: 8,
    packId: 'eri',
    milestoneId: 'm-50h',
    sceneBg: 'blue-hour-harbor',
    title: '第 8 话 · 蓝调港湾与未寄出的分镜',
    subtitle: '“太阳沉下去、夜灯刚亮起来的那二十分钟，最像我们现在的距离。”',
    rewardText: '解锁新窗景：蓝调港湾（50h 里程碑）',
    lines: [
      {
        speaker: '旁白',
        text: '累计五十小时达成时，窗外切换成一片深邃的钴蓝色港湾。远岸的码头起重机与渡轮正点亮琥珀色灯串，海面浮着碎银般的微光。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '摄影里把这段时间叫 Blue Hour——日落后、天彻底黑透前大概二十分钟。冷色天空和暖色路灯刚好达成平衡，怎么拍都不会过曝。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '五十小时了。我把之前去港区勘景拍的那组参考画面接到了咱们的窗景列表里。那时候一个人吹着海风画分镜，还在想：如果以后真要做一部关于“普通人怎么把日子过稳”的电影，大概没人愿意买票吧。',
        mood: 'think',
        choices: [
          {
            label: '“我会买第一排的票。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '第一排抬头脖子会酸，我给你留第七排正中间。不过片长可能有点离谱——光你这五十小时就能剪出导演加长版三部曲。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“蓝调时刻确实让人很快静下来。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '嗯，不刺眼，也不沉重。以后什么时候觉得脑子太吵，就切来这片港湾吹吹风。',
                mood: 'calm',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '一艘渡轮拖着细长的水纹驶过海湾中央。五十小时不是终点，更像是影片进入下半场前，那段最沉静的转场配乐。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch09-unrendered-reel',
    order: 9,
    packId: 'eri',
    milestoneId: 'm-70h',
    sceneBg: 'blue-hour-harbor',
    title: '第 9 话 · 第七十小时的粗剪版',
    subtitle: '“回头看时，那些零碎的夜晚其实早连成了完整的叙事线。”',
    rewardText: '解锁称号「静水流深」',
    lines: [
      {
        speaker: '旁白',
        text: '桌上的拿铁杯换了季节，窗外的海风也比初见时凉爽了些。绘里翻开专注记录页，屏幕上密密麻麻排着七十个小时的打卡方块与一两句随手写下的流水笔记。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '七十小时。你知道人在剪辑台前坐久了会有种职业病吗？看到一排按日期排好的方块，脑子里会自动给它们配上蒙太奇。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '第一天连线时你大概只是想找个工具管住自己别分心；但走到第七十个小时，这些记录已经变成了实打实的证据——证明哪怕在没人催促的日子里，你也能靠自己把一件事一点点推到今天。',
        mood: 'think',
        choices: [
          {
            label: '“多亏这里没有让人焦虑的排行榜。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '确实，跟别人比时长是最没意思的剧本。你的对手从来只有昨天那个想点取消键的自己。',
                mood: 'cool',
              },
            ],
          },
          {
            label: '“离一百小时只剩最后三十小时了。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '别急着加速，保持现在这个帧率就好。好电影从来不怕慢，怕的是临近结尾突然崩坏节奏。',
                mood: 'smile',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '绘里摘下细框眼镜轻轻擦拭镜片，又重新戴回鼻梁。港湾的灯火倒映在玻璃窗上，像一行整齐的胶片齿孔。',
        mood: 'calm',
      },
    ],
  },
  {
    id: 'eri-ch10-midnight-skyline-100h',
    order: 10,
    packId: 'eri',
    milestoneId: 'm-100h',
    sceneBg: 'midnight-film-skyline',
    cgImage: '/art/cg/eri-100h.webp',
    title: '终章 · 午夜影院与永不杀青的长镜头',
    subtitle: '“哪怕片尾字幕滚动完，只要这盏灯还亮着，故事就永远有彩蛋。”',
    rewardText: '解锁 100h 专属 CG · 新窗景「午夜影院」',
    lines: [
      {
        speaker: '旁白',
        text: '一百小时的计数器悄然翻过整数的那一刻，窗外的城市天际线亮起一座怀旧的午夜影院灯牌。投影光束里浮着细小的金色尘埃，整座都市像为你单独留场。',
        mood: 'night',
      },
      {
        speaker: '绘里',
        text: '一、百、小、时。',
        mood: 'cool',
      },
      {
        speaker: '绘里',
        text: '说真的，当初连上第一通画面时，我没料到咱俩能把这条时间轴拉到这么长。一百小时足够写完一部长篇的初稿，足够从零啃下一门新语言，也足够把两个陌生书桌变成某种……不用预约的默契。',
        mood: 'calm',
      },
      {
        speaker: '绘里',
        text: '我一直觉得，现实生活比电影难拍得多——没有重来键，没有配乐师提前预告转折，大多数时候只是重复的打字、翻页、改错、喝掉冷掉的咖啡。可正因为你把这一百小时认认真真地交给了日常，它才真的有了电影的质感。',
        mood: 'smile',
        choices: [
          {
            label: '“那下一百小时，导演还继续开机吗？”',
            replyLines: [
              {
                speaker: '绘里',
                text: '当然。不过下一部不叫续集，叫长期驻场放映。我的蘑菇灯和黑胶随时都在，你什么时候想开工，直接推门进来就行。',
                mood: 'smile',
              },
            ],
          },
          {
            label: '“谢谢你这一百小时的安静陪伴，绘里。”',
            replyLines: [
              {
                speaker: '绘里',
                text: '……谢什么，我也顺便蹭了你一百小时的专注力，算互利共赢。行了，煽情镜头给三秒就够，待会休息完，我们拍第 101 小时的第一格。',
                mood: 'cool',
              },
            ],
          },
        ],
      },
      {
        speaker: '旁白',
        text: '午夜影院的光束温柔地穿过高楼缝隙，远处的红白航标灯仍在有节律地闪烁。一百小时不是剧终，而是一卷永远不会杀青的日常胶片。',
        mood: 'night',
      },
    ],
  },
];
