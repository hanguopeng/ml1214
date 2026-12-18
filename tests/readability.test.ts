import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { useUi } from '../src/game/uiStore';

const css = readFileSync(resolve(process.cwd(), 'src/styles/global.css'), 'utf8');

function fontSizeOf(selector: string): number {
  const idx = css.indexOf(selector);
  expect(idx, `缺少样式规则 ${selector}`).toBeGreaterThanOrEqual(0);
  const block = css.slice(idx, css.indexOf('}', idx));
  const m = block.match(/font-size:\s*([\d.]+)px/);
  expect(m, `${selector} 未声明 px 字号`).not.toBeNull();
  return Number(m![1]);
}

describe('战斗可读性：字号', () => {
  it('单位名与技能描述字号 ≥ 12px', () => {
    expect(fontSizeOf('.unit-name {')).toBeGreaterThanOrEqual(12);
    expect(fontSizeOf('.battle-desc {')).toBeGreaterThanOrEqual(12);
    expect(fontSizeOf('.skill-cd-tip {')).toBeGreaterThanOrEqual(12);
    expect(fontSizeOf('.battle-actor .ba-hint {')).toBeGreaterThanOrEqual(12);
  });
});

describe('uiStore：lastBattleSeed', () => {
  beforeEach(() => {
    useUi.setState({ lastBattleSeed: null });
  });

  it('初始为 null，setter 记录 seed 且不影响其他状态', () => {
    expect(useUi.getState().lastBattleSeed).toBeNull();
    const before = useUi.getState().battleKey;
    useUi.getState().setLastBattleSeed(123456789);
    expect(useUi.getState().lastBattleSeed).toBe(123456789);
    expect(useUi.getState().battleKey).toBe(before);
  });
});
