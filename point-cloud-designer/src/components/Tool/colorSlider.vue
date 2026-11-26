<template>
    <div class="pcs-row">
        <span>{{ $$('setting_pointcolor') }}</span>
        <a-button
            class="pcs-reset-icon"
            :title="$$('setting_colorreset')"
            :aria-label="$$('setting_colorreset')"
            size="small"
            @click="onResetColor"
        >
            <RetweetOutlined />
        </a-button>
    </div>
    <div class="pcs-color-range">
        <label for="pcs-color-height-lower">{{ heightText('height-lower') }}</label>
        <a-input-number
            id="pcs-color-height-lower"
            v-model:value="config.pointHeight[0]"
            size="small"
            :precision="1"
            :step="0.1"
            :min="config.pointInfo.min.z"
            :max="config.pointHeight[1] ?? config.pointInfo.max.z"
            @change="updateHeight()"
            @blur="onBlur"
        />
        <label for="pcs-color-height-upper">{{ heightText('height-upper') }}</label>
        <a-input-number
            id="pcs-color-height-upper"
            v-model:value="config.pointHeight[1]"
            size="small"
            :precision="1"
            :step="0.1"
            :min="config.pointHeight[0] ?? config.pointInfo.min.z"
            :max="config.pointInfo.max.z"
            @change="updateHeight()"
            @blur="onBlur"
        />
    </div>
    <div class="color-item-container">
        <a-tooltip trigger="click" placement="topLeft">
            <template #title>
                <color-picker
                    :isWidget="true"
                    pickerType="chrome"
                    useType="pure"
                    :disableAlpha="true"
                    :disableHistory="true"
                    v-model:pureColor="config.edgeColor[0]"
                    @pureColorChange="() => refreshColors()"
                ></color-picker>
            </template>
            <div class="color-span" :style="{ background: config.edgeColor[0] }"></div>
        </a-tooltip>
        <div :style="{ background: colorGradient }" class="color-slider">
            <a-slider
                style="margin: 0; width: 100%"
                :value="sliderHeight"
                range
                :min="round(config.pointInfo.min.z)"
                :max="round(config.pointInfo.max.z)"
                :step="0.1"
                :tipFormatter="tipFormatter"
                @change="onChangeHeight"
                @afterChange="updateHeight(true)"
            />
        </div>
        <a-tooltip trigger="click" placement="topLeft">
            <template #title>
                <color-picker
                    :isWidget="true"
                    pickerType="chrome"
                    useType="pure"
                    :disableAlpha="true"
                    :disableHistory="true"
                    v-model:pureColor="config.edgeColor[1]"
                    @pureColorChange="() => refreshColors()"
                />
            </template>
            <div class="color-span" :style="{ background: config.edgeColor[1] }"></div>
        </a-tooltip>
    </div>
</template>

<script lang="ts" setup>
    import { RetweetOutlined } from '@ant-design/icons-vue';
    import { computed, onBeforeUnmount } from 'vue';
    import * as THREE from 'three';
    import { PointsMaterial, utils as renderUtils } from 'pc-render';
    import { throttle } from 'lodash';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';
    import * as rangeLocale from '../MainView/lang';

    const editor = useInjectEditor();
    const config = editor.state.config;
    const $$ = editor.bindLocale(locale);
    const heightText = editor.bindLocale(rangeLocale);

    // 色带上的位置与当前帧实际高度范围对应。
    const colorGradient = computed(() => {
        const colors = renderUtils.getThemeColor(config.edgeColor);
        const low = config.pointInfo.min.z;
        const high = config.pointInfo.max.z;
        if (high <= low) {
            return `linear-gradient(90deg, ${config.edgeColor.join(', ')})`;
        }
        const [min, max] = sliderHeight.value;
        const stops = colors.map((color, index) => {
            const height = THREE.MathUtils.mapLinear(index, 0, colors.length - 1, min, max);
            return `${color} ${THREE.MathUtils.mapLinear(height, low, high, 0, 100)}%`;
        });
        return `linear-gradient(90deg, ${config.edgeColor[0]} 0%, ${stops.join(', ')}, ${config.edgeColor[1]} 100%)`;
    });

    const sliderHeight = computed(() =>
        config.pointHeight.map((value, index) => {
            const min = round(config.pointInfo.min.z);
            const max = round(config.pointInfo.max.z);
            return Number.isFinite(value)
                ? THREE.MathUtils.clamp(value, min, max)
                : index === 0 ? min : max;
        }),
    );

    /** 色带或其端点变化时只刷新当前点云材质。 */
    const refreshColors = throttle(() => {
        const points = editor.pc.groupPoints.children[0] as THREE.Points | undefined;
        if (!points) return;
        const material = points.material as PointsMaterial;
        material.setUniforms({
            pointHeight: new THREE.Vector2().fromArray(config.pointHeight),
            edgeColor: config.edgeColor,
        });
        editor.pc.render();
    }, 100);
    onBeforeUnmount(() => refreshColors.cancel());

    /** 拖动色带把新上下限同步到数字输入框。 */
    function onChangeHeight(value: number[]): void {
        config.pointHeight = [value[0], value[1]];
        updateHeight();
    }

    /** 编辑中的空值暂不更新；保留原有地面参考高度联动。 */
    function updateHeight(force = false): void {
        const [min, max] = config.pointHeight;
        if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return;
        const frame = editor.getCurrentFrame();
        if (frame) editor.dataResource.setGround(min, frame.id);
        editor.pc.ground.plane.constant = min;
        editor.pc.groupTrack.position.z = min;
        refreshColors();
        if (force) refreshColors.flush();
    }

    /** 输入留空时恢复当前帧的对应高度边界。 */
    function onBlur(): void {
        if (!Number.isFinite(config.pointHeight[0])) config.pointHeight[0] = config.pointInfo.min.z;
        if (!Number.isFinite(config.pointHeight[1])) config.pointHeight[1] = config.pointInfo.max.z;
        updateHeight(true);
    }

    /** 恢复原有的蓝红端点颜色。 */
    function onResetColor(): void {
        config.edgeColor = ['#000dff', '#ff0000'];
        refreshColors();
        refreshColors.flush();
    }

    const tipFormatter = (value: number) => value.toFixed(1);
    const round = (value: number) => Math.round(value * 10) / 10;
</script>
<style lang="less">
    .pc-workbench-settings-popover .setting {
        .pcs-color-range {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr) auto minmax(0, 1fr);
            gap: 6px 8px;
            align-items: center;
            min-height: 34px;
            padding-left: 8px;

            .ant-input-number {
                min-width: 0;
                width: 100%;
            }
        }
        .color-item-container {
            margin: 8px 0 8px 8px;
            min-height: 18px;
        }
    }
    .color-item-container {
        display: flex;
        margin-top: 8px;
        align-items: center;
        min-height: 10px;
        flex-direction: row;

        .color-span {
            border: 1px solid white;
            width: 16px;
            height: 16px;
        }

        .color-slider {
            position: relative;
            margin: 0 8px;
            height: 10px;
            flex: 1;


            .ant-slider-track {
                background-color: transparent !important;
            }

            .ant-slider-rail {
                background-color: transparent !important;
            }
        }
    }
</style>
