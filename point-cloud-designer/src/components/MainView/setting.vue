<template>
    <div class="main-view-setting">
        <div class="pc-setting-primary-title">{{ $$('range-section') }}</div>
        <div class="pc-setting-secondary-title"> {{ $$('height-range') }}(m) </div>
        <div class="pc-range-row">
            <a-input-number
                v-model:value="config.heightRange[0]"
                size="small"
                @change="update"
                @blur="onBlur"
                :precision="1"
                :min="config.pointInfo.min.z"
                :max="config.heightRange[1] ?? config.pointInfo.max.z"
                :step="0.1"
                style="width: 60px"
            ></a-input-number>
            <span>~</span>
            <a-input-number
                v-model:value="config.heightRange[1]"
                size="small"
                @change="update"
                @blur="onBlur"
                :precision="1"
                :min="config.heightRange[0] ?? config.pointInfo.min.z"
                :max="config.pointInfo.max.z"
                :step="0.1"
                style="width: 60px"
            ></a-input-number>
            <a-button
                :title="$$('reset')"
                size="small"
                style="border: none; float: right"
                @click="onReset"
            >
                <template #icon>
                    <RetweetOutlined />
                </template>
            </a-button>
        </div>
        <div class="pc-setting-secondary-title"> {{ $$('roi-title') }}(m) </div>
        <div class="pc-range-row pc-range-grid">
            <label>{{ $$('roi-forward') }}</label>
            <a-input-number
                v-model:value="roi.forward"
                size="small"
                :min="1"
                :max="200"
                :step="1"
                style="width: 64px"
                @change="onRoiChange"
                @blur="onRoiBlur"
            />
            <label>{{ $$('roi-backward') }}</label>
            <a-input-number
                v-model:value="roi.backward"
                size="small"
                :min="1"
                :max="200"
                :step="1"
                style="width: 64px"
                @change="onRoiChange"
                @blur="onRoiBlur"
            />
            <label>{{ $$('roi-left') }}</label>
            <a-input-number
                v-model:value="roi.left"
                size="small"
                :min="1"
                :max="200"
                :step="1"
                style="width: 64px"
                @change="onRoiChange"
                @blur="onRoiBlur"
            />
            <label>{{ $$('roi-right') }}</label>
            <a-input-number
                v-model:value="roi.right"
                size="small"
                :min="1"
                :max="200"
                :step="1"
                style="width: 64px"
                @change="onRoiChange"
                @blur="onRoiBlur"
            />
        </div>
    </div>
</template>
<script lang="ts" setup>
    import { reactive } from 'vue';
    import { RetweetOutlined } from '@ant-design/icons-vue';
    import { PointsMaterial } from 'pc-render';
    import { useInjectEditor } from '../../state';
    import * as THREE from 'three';
    import * as locale from './lang';
    import { applyRoiVisualization, getEditorRoi, setEditorRoi } from '../../common/roi';

    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const config = editor.state.config;
    const loaded = getEditorRoi(editor);
    const roi = reactive({
        forward: loaded.forward,
        backward: loaded.backward,
        left: loaded.left,
        right: loaded.right,
    });

    /** Restore empty height bounds without treating a valid zero as an empty value. */
    function verify() {
        const heightRange = config.heightRange;
        if (!Number.isFinite(heightRange[0])) {
            heightRange[0] = config.pointInfo.min.z;
        }
        if (!Number.isFinite(heightRange[1])) {
            heightRange[1] = config.pointInfo.max.z;
        }
    }
    /** Commit valid height limits when focus leaves either input. */
    function onBlur() {
        verify();
        update();
    }
    /** Restore both height bounds to the loaded cloud's vertical extent. */
    function onReset() {
        config.heightRange[0] = config.pointInfo.min.z;
        config.heightRange[1] = config.pointInfo.max.z;
        update();
    }
    /** Resize in vehicle coordinates once all four distance inputs are valid. */
    function onRoiChange() {
        // An input can be temporarily empty while the user replaces its value.
        if (
            !Object.values(roi).every(
                (value) => Number.isFinite(value) && value >= 1 && value <= 200,
            )
        )
            return;
        setEditorRoi(editor, { ...roi });
    }

    /** Discard incomplete edits on blur, retaining the last valid distances. */
    function onRoiBlur() {
        onRoiChange();
        Object.assign(roi, getEditorRoi(editor));
    }

    /** Apply height filtering and fence geometry together, including a zero upper bound. */
    function update() {
        const heightRange = config.heightRange;
        if (!heightRange.every(Number.isFinite) || heightRange[0] > heightRange[1]) return;
        const points = editor.pc.groupPoints.children[0] as THREE.Points | undefined;
        // Inputs can render before the first cloud is ready.
        if (!points) return;
        const material = points.material as PointsMaterial;
        material.setUniforms({ heightRange: new THREE.Vector2().fromArray(heightRange) });
        applyRoiVisualization(editor);
    }

    // Initial ROI fence
    setEditorRoi(editor, { ...roi });
</script>
<style scoped lang="less">
    .main-view-setting {
        // 复用原高度和范围更新逻辑，仅调整为设置面板内的流式表单。
        margin: 0 0 12px;
        color: #b7c4d7;
        font-size: 13px;
        line-height: 22px;
        .pc-range-row {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-bottom: 6px;
        }
        // 一级与二级标题分别沿用“点云显示”和“点大小”的文本层级。
        .pc-setting-primary-title {
            margin-bottom: 8px;
            color: #dce6f5;
            font-size: 0.8125rem;
            font-weight: 600;
        }
        .pc-setting-secondary-title {
            min-height: 32px;
            color: #b7c4d7;
            font-size: 0.8125rem;
            font-weight: 400;
            line-height: 26px;
        }
        .pc-range-grid {
            display: grid;
            // 四个字段顺序保持前、后、左、右，两项一行。
            grid-template-columns: auto 1fr auto 1fr;
            gap: 6px 8px;
            align-items: center;
            label {
                color: #b7c4d7;
                font-size: 12px;
                font-weight: 400;
            }
        }
    }
</style>
