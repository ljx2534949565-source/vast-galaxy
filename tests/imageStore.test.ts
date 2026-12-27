import { beforeEach, describe, expect, it } from 'vitest';
import { detectVisionModel, isVisionEnabled } from '@/utils/ai';
import { buildRequestBody, buildTurnContentForApi } from '@/utils/chat';
import {
  deleteImage,
  getImageDataUrl,
  pruneUnusedImages,
  resetImageStoreForTest,
  saveImage
} from '@/utils/imageStore';

describe('vision capability detection', () => {
  it('heuristically detects common vision models and respects manual override', () => {
    expect(detectVisionModel('gemini-3.5-flash-lite')).toBe(true);
    expect(detectVisionModel('gpt-4o-mini')).toBe(true);
    expect(detectVisionModel('gpt-4.1')).toBe(true);
    expect(detectVisionModel('claude-3.5-sonnet')).toBe(true);
    expect(detectVisionModel('qwen-vl-max')).toBe(true);
    expect(detectVisionModel('glm-4v-flash')).toBe(true);
    expect(detectVisionModel('deepseek-flash')).toBe(false);
    expect(detectVisionModel('text-embedding-3-large')).toBe(false);

    expect(isVisionEnabled({ provider: 'local', model: 'gemini-2.5-pro', supportsVision: true })).toBe(false);
    expect(isVisionEnabled({ provider: 'cloud', model: 'gemini-2.5-pro', supportsVision: false })).toBe(false);
    expect(isVisionEnabled({ provider: 'cloud', model: 'custom-model', supportsVision: true })).toBe(true);
    expect(isVisionEnabled({ provider: 'cloud', model: 'gpt-4o' })).toBe(true);
  });
});

describe('multimodal payload & downgrade', () => {
  const sampleUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

  it('assembles OpenAI image_url parts when vision is enabled', () => {
    const content = buildTurnContentForApi(
      {
        content: '这道题选什么？',
        imageIds: [{ id: 'img_1', width: 800, height: 600 }],
        imageDataUrls: [sampleUrl]
      },
      true
    );
    expect(Array.isArray(content)).toBe(true);
    if (!Array.isArray(content)) return;
    expect(content[0]).toEqual({ type: 'text', text: '这道题选什么？' });
    expect(content[1]).toEqual({ type: 'image_url', image_url: { url: sampleUrl } });
  });

  it('downgrades image turns to [附带 N 张图片] for text-only models', () => {
    const downgraded = buildTurnContentForApi(
      {
        content: '帮我看看',
        imageIds: [
          { id: 'img_1', width: 800, height: 600 },
          { id: 'img_2', width: 640, height: 480 }
        ],
        imageDataUrls: [sampleUrl]
      },
      false
    );
    expect(downgraded).toBe('帮我看看\n[附带 2 张图片]');

    const body = buildRequestBody(
      [
        {
          role: 'user',
          content: '测试',
          at: 1,
          imageIds: [{ id: 'img_1', width: 100, height: 100 }],
          imageDataUrls: [sampleUrl]
        }
      ],
      'deepseek-flash',
      'sys',
      false,
      1024,
      { supportsVision: false }
    );
    expect((body.messages as Array<{ content: unknown }>)[1].content).toBe('测试\n[附带 1 张图片]');
  });
});

describe('imageStore (memory fallback when IndexedDB absent)', () => {
  beforeEach(() => {
    resetImageStoreForTest();
  });

  it('saves, reads, deletes, and prunes images without touching localStorage', async () => {
    const ref1 = await saveImage({
      id: 'img_a',
      dataUrl: 'data:image/jpeg;base64,AAAA',
      width: 640,
      height: 480
    });
    const ref2 = await saveImage({
      id: 'img_b',
      dataUrl: 'data:image/jpeg;base64,BBBB',
      width: 320,
      height: 240
    });

    expect(ref1.id).toBe('img_a');
    expect(await getImageDataUrl('img_a')).toBe('data:image/jpeg;base64,AAAA');
    expect(await getImageDataUrl('img_b')).toBe('data:image/jpeg;base64,BBBB');

    const pruned = await pruneUnusedImages(['img_a']);
    expect(pruned).toBe(1);
    expect(await getImageDataUrl('img_b')).toBe('');
    expect(await getImageDataUrl('img_a')).toBe('data:image/jpeg;base64,AAAA');

    await deleteImage('img_a');
    expect(await getImageDataUrl('img_a')).toBe('');
  });
});
