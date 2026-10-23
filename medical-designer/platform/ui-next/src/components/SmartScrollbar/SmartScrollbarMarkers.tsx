import React, { useMemo } from 'react';
import { useSmartScrollbarLayoutContext } from './SmartScrollbar';

interface SmartScrollbarMarkersProps {
  marked: Uint8Array;
  /**
   * 与 useByteArray 的 version 一起用：marked 原地改写时靠 version 触发重绘。
   */
  version: number;
  /** 标记颜色。默认琥珀色，在 loaded/viewed 灰色带上更醒目 */
  className?: string;
  /** 每个标记的最小像素高度，避免层数多时变成看不见的 1px */
  minTickPx?: number;
  /** title 前缀，悬停显示「有标注 · 第 N 层」 */
  labelPrefix?: string;
}

/**
 * 在滚动条轨道上按层画短横标记（适合稀疏的「已标注层」指示）。
 * 点击仍走 SmartScrollbar 的轨道跳转逻辑。
 */
export const SmartScrollbarMarkers = React.memo(function SmartScrollbarMarkers({
  marked,
  version,
  className = 'bg-amber-400',
  minTickPx = 3,
  labelPrefix = '有标注',
}: SmartScrollbarMarkersProps) {
  const { total, trackHeight, effectiveWidth, fillPadding } = useSmartScrollbarLayoutContext();

  const ticks = useMemo(() => {
    if (!marked?.length || total <= 0 || trackHeight <= 0) {
      return [] as { index: number; top: number; height: number }[];
    }

    const fillHeight = Math.max(0, trackHeight - fillPadding * 2);
    if (fillHeight <= 0) {
      return [];
    }

    const result: { index: number; top: number; height: number }[] = [];
    const denom = Math.max(1, total - 1);

    for (let i = 0; i < marked.length && i < total; i++) {
      if (!marked[i]) {
        continue;
      }

      // 与 indicator 一致：按索引线性映射到填充区
      const center = total === 1 ? fillHeight / 2 : (i / denom) * fillHeight;
      const height = Math.min(fillHeight, Math.max(minTickPx, fillHeight / Math.max(total, 1)));
      const top = fillPadding + Math.max(0, Math.min(fillHeight - height, center - height / 2));
      result.push({ index: i, top, height });
    }

    // version 参与依赖，保证原地写字节也能重算
    void version;
    return result;
  }, [marked, version, total, trackHeight, fillPadding, minTickPx]);

  if (ticks.length === 0) {
    return null;
  }

  return (
    <>
      {ticks.map(tick => (
        <div
          key={tick.index}
          className={`pointer-events-none absolute rounded-sm shadow-sm ${className}`}
          title={`${labelPrefix} · 第 ${tick.index + 1} 层`}
          style={{
            left: -1,
            top: tick.top,
            width: Math.max(effectiveWidth + 2, 6),
            height: tick.height,
            zIndex: 2,
          }}
        />
      ))}
    </>
  );
});
