<template>
    <div class="header-performance" title="性能">
        <span class="header-performance__metric header-performance__metric--fps">
            <span class="header-performance__label">FPS</span>
            <span class="header-performance__value">{{ stats.fps }}</span>
        </span>
        <span class="header-performance__divider"></span>
        <span class="header-performance__metric header-performance__metric--ms">
            <span class="header-performance__label">MS</span>
            <span class="header-performance__value">{{ stats.ms }}</span>
        </span>
        <span class="header-performance__divider"></span>
        <span class="header-performance__metric header-performance__metric--mem">
            <span class="header-performance__label">MEM</span>
            <span class="header-performance__value">{{ stats.mem }}</span>
        </span>
        <div class="header-performance__popover">
            <div
                class="header-performance__chart"
                v-for="metric in metricCharts"
                :key="metric.key"
            >
                <div class="header-performance__chart-head">
                    <span :class="['header-performance__chart-label', `is-${metric.key}`]">
                        {{ metric.label }}
                    </span>
                    <span class="header-performance__chart-value">{{ metric.value }}</span>
                </div>
                <svg
                    class="header-performance__svg"
                    :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                >
                    <polyline
                        class="header-performance__grid-line"
                        :points="`0 ${chartHeight - 1} ${chartWidth} ${chartHeight - 1}`"
                    />
                    <polyline
                        class="header-performance__grid-line"
                        :points="`0 ${Math.round(chartHeight / 2)} ${chartWidth} ${Math.round(chartHeight / 2)}`"
                    />
                    <polyline
                        :class="[
                            'header-performance__line',
                            `header-performance__line--${metric.key}`,
                        ]"
                        :points="metric.points"
                    />
                </svg>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { computed, onMounted, onUnmounted, reactive } from 'vue';

    type MetricKey = 'fps' | 'ms' | 'mem';

    let rafId = 0;
    let lastFrameTime = performance.now();
    let sampleStart = lastFrameTime;
    let frames = 0;
    const maxHistoryLength = 36;
    const chartWidth = 220;
    const chartHeight = 42;
    let stats = reactive({
        fps: 0,
        ms: 0,
        mem: '--',
    });
    let history = reactive<Record<MetricKey, number[]>>({
        fps: [],
        ms: [],
        mem: [],
    });

    let metricCharts = computed(() => [
        {
            key: 'fps' as const,
            label: 'FPS',
            value: stats.fps,
            points: createPoints(history.fps, 0, 120),
        },
        {
            key: 'ms' as const,
            label: 'MS',
            value: stats.ms,
            points: createPoints(history.ms, 0, getSeriesMax(history.ms, 34)),
        },
        {
            key: 'mem' as const,
            label: 'MEM',
            value: stats.mem,
            points: createPoints(
                history.mem,
                getSeriesMin(history.mem),
                getSeriesMax(history.mem, 100),
            ),
        },
    ]);

    function readMemory() {
        let memory = (performance as any).memory;
        if (!memory?.usedJSHeapSize) {
            stats.mem = '--';
            return undefined;
        }
        let value = Math.round(memory.usedJSHeapSize / 1024 / 1024);
        stats.mem = `${value}`;
        return value;
    }

    function pushHistory(key: MetricKey, value?: number) {
        if (typeof value !== 'number' || Number.isNaN(value)) return;
        history[key].push(value);
        if (history[key].length > maxHistoryLength) {
            history[key].splice(0, history[key].length - maxHistoryLength);
        }
    }

    function getSeriesMin(values: number[]) {
        if (!values.length) return 0;
        return Math.min(...values);
    }

    function getSeriesMax(values: number[], fallback: number) {
        if (!values.length) return fallback;
        return Math.max(fallback, ...values);
    }

    function createPoints(values: number[], min: number, max: number) {
        let source = values.length > 1 ? values : [0, 0];
        let range = Math.max(1, max - min);
        return source
            .map((value, index) => {
                let x = (index / Math.max(1, source.length - 1)) * chartWidth;
                let percent = Math.min(1, Math.max(0, (value - min) / range));
                let y = chartHeight - percent * (chartHeight - 4) - 2;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
    }

    function update(now: number) {
        frames += 1;
        stats.ms = Math.max(0, Math.round(now - lastFrameTime));
        lastFrameTime = now;

        if (now - sampleStart >= 500) {
            stats.fps = Math.round((frames * 1000) / (now - sampleStart));
            frames = 0;
            sampleStart = now;
            pushHistory('fps', stats.fps);
            pushHistory('ms', stats.ms);
            pushHistory('mem', readMemory());
        }

        rafId = requestAnimationFrame(update);
    }

    onMounted(() => {
        readMemory();
        rafId = requestAnimationFrame(update);
    });

    onUnmounted(() => {
        cancelAnimationFrame(rafId);
    });
</script>

<style lang="less">
    .header-performance {
        height: 34px;
        padding: 0 14px;
        border: 1px solid #273a59;
        border-radius: 9px;
        background: #111827;
        display: inline-flex;
        align-items: center;
        gap: 11px;
        box-shadow: inset 0 0 0 1px rgba(69, 100, 148, 0.16);
        color: #a9b8cd;
        white-space: nowrap;
        position: relative;
        cursor: default;

        &:hover {
            border-color: #2f5485;
            background: #121d31;
        }

        &:hover .header-performance__popover {
            opacity: 1;
            visibility: visible;
            transform: translateY(0);
            pointer-events: auto;
        }
    }

    .header-performance__metric {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        line-height: 1;
        font-weight: 700;
    }

    .header-performance__label {
        letter-spacing: 0;
    }

    .header-performance__value {
        min-width: 18px;
        text-align: right;
        color: #dce6f5;
    }

    .header-performance__metric--fps {
        color: #5ef6ff;
    }

    .header-performance__metric--ms {
        color: #7ff0a2;
    }

    .header-performance__metric--mem {
        color: #ff9ad4;
    }

    .header-performance__divider {
        width: 1px;
        height: 14px;
        background: #31445f;
    }

    .header-performance__popover {
        position: absolute;
        top: calc(100% + 8px);
        left: 0;
        width: 268px;
        padding: 12px;
        border: 1px solid #2b4568;
        border-radius: 8px;
        background: rgba(12, 20, 34, 0.98);
        box-shadow:
            0 14px 34px rgba(0, 0, 0, 0.38),
            inset 0 0 0 1px rgba(88, 128, 186, 0.12);
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transform: translateY(-4px);
        transition:
            opacity 0.16s ease,
            transform 0.16s ease,
            visibility 0.16s ease;
        z-index: 30;
    }

    .header-performance__chart {
        display: grid;
        grid-template-columns: 38px 1fr;
        column-gap: 8px;
        align-items: center;

        & + & {
            margin-top: 10px;
        }
    }

    .header-performance__chart-head {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 0;
    }

    .header-performance__chart-label {
        font-size: 12px;
        line-height: 1;
        font-weight: 700;

        &.is-fps {
            color: #5ef6ff;
        }

        &.is-ms {
            color: #7ff0a2;
        }

        &.is-mem {
            color: #ff9ad4;
        }
    }

    .header-performance__chart-value {
        color: #dce6f5;
        font-size: 12px;
        line-height: 1;
        font-weight: 700;
    }

    .header-performance__svg {
        width: 100%;
        height: 42px;
        overflow: visible;
    }

    .header-performance__grid-line {
        fill: none;
        stroke: rgba(99, 123, 155, 0.22);
        stroke-width: 1;
        vector-effect: non-scaling-stroke;
    }

    .header-performance__line {
        fill: none;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
        vector-effect: non-scaling-stroke;
    }

    .header-performance__line--fps {
        stroke: #5ef6ff;
    }

    .header-performance__line--ms {
        stroke: #7ff0a2;
    }

    .header-performance__line--mem {
        stroke: #ff9ad4;
    }
</style>
