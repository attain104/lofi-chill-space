import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BREAK_TOPICS,
  buildFocusStartDialogue,
  buildTodoDoneDialogue,
  ERI_BREAK_TOPICS,
  pickBreakDialogue,
  pickContextualChat,
} from './companionDialogues';

describe('companionDialogues multi-pack support', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('selects pack-specific break topics and avoids immediate repeats', () => {
    const xiaoyu = pickBreakDialogue(null, 'xiaoyu');
    expect(BREAK_TOPICS.some((t) => t.id === xiaoyu.id)).toBe(true);

    const eri = pickBreakDialogue(null, 'eri');
    expect(ERI_BREAK_TOPICS.some((t) => t.id === eri.id)).toBe(true);

    const eriNext = pickBreakDialogue(eri.id, 'eri');
    expect(ERI_BREAK_TOPICS.some((t) => t.id === eriNext.id)).toBe(true);
    expect(eriNext.id).not.toBe(eri.id);
  });

  it('builds distinct focus-start and todo-done dialogues for Xiaoyu vs Eri', () => {
    const xFocus = buildFocusStartDialogue('写单元测试', 'xiaoyu');
    const eFocus = buildFocusStartDialogue('写单元测试', 'eri');
    expect(xFocus.tag).toBe('连线专注');
    expect(eFocus.tag).toBe('连线开机');
    expect(eFocus.text).toContain('写单元测试');

    const xDone = buildTodoDoneDialogue('整理笔记', 'xiaoyu');
    const eDone = buildTodoDoneDialogue('整理笔记', 'eri');
    expect(xDone.tag).toBe('完成一件小事');
    expect(eDone.tag).toBe('阶段落袋');
    expect(eDone.text).toContain('整理笔记');
  });

  it('keeps Eri urban scene commentary aligned with the active vista', () => {
    // Force scene-matched branch (Math.random() < 0.45)
    vi.spyOn(Math, 'random').mockReturnValue(0.1);

    const rainChat = pickContextualChat({
      theme: 'night',
      presetId: 'rain',
      sceneId: 'urban-neon-rain',
      musicPlaying: true,
      packId: 'eri',
    });
    expect(rainChat.id).toBe('eri-chat-urban-rain');

    const dawnChat = pickContextualChat({
      theme: 'paper',
      presetId: 'forest',
      sceneId: 'dawn-metro-bay',
      musicPlaying: false,
      packId: 'eri',
    });
    expect(dawnChat.id).toBe('eri-chat-dawn-bay');

    // When picking from general pool, never emit unrelated scene-specific urban lines
    vi.spyOn(Math, 'random').mockReturnValue(0.8);
    for (let i = 0; i < 6; i++) {
      const snowGeneral = pickContextualChat({
        theme: 'night',
        presetId: 'night-wind',
        sceneId: 'midnight-snow-tower',
        musicPlaying: false,
        packId: 'eri',
      });
      expect(snowGeneral.id).not.toBe('eri-chat-dawn-bay');
      expect(snowGeneral.id).not.toBe('eri-chat-dusk-rooftop');
      expect(snowGeneral.id).not.toBe('eri-chat-urban-rain');
      expect(snowGeneral.id).not.toBe('eri-chat-blue-harbor');
      expect(snowGeneral.id).not.toBe('eri-chat-midnight-cinema');
      expect(snowGeneral.id).not.toBe('eri-chat-dawn-cloud');
      expect(snowGeneral.id).not.toBe('eri-chat-lofi');
    }
  });

  it('surfaces tailored commentary for the 5 new milestone window scenes', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.0);

    const fireworks = pickContextualChat({
      theme: 'night',
      presetId: 'none',
      sceneId: 'summer-fireworks-town',
      musicPlaying: false,
      packId: 'xiaoyu',
    });
    expect(fireworks.id).toBe('chat-fireworks');

    const harbor = pickContextualChat({
      theme: 'dusk',
      presetId: 'none',
      sceneId: 'blue-hour-harbor',
      musicPlaying: false,
      packId: 'eri',
    });
    expect(harbor.id).toBe('eri-chat-blue-harbor');

    const dawnCloud = pickContextualChat({
      theme: 'paper',
      presetId: 'none',
      sceneId: 'dawn-cloud-sea',
      musicPlaying: false,
      packId: 'eri',
    });
    expect(dawnCloud.id).toBe('eri-chat-dawn-cloud');
  });
});
