<template>
    <div class="main-view-setting">
        <div class="item">
            <label>{{ $$('height-range') }}:</label>
        </div>
        <div class="item">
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
        <div class="item" style="margin-top: 8px">
            <label>{{ $$('roi-title') }} (m):</label>
        </div>
        <div class="item roi-grid">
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
<style lang="less">
    .main-view-setting {
        // The parent info overlay ignores pointer events; settings must remain interactive.
        pointer-events: auto;
        .roi-grid {
            display: grid;
            grid-template-columns: auto 1fr;
            gap: 4px 8px;
            align-items: center;
            label {
                color: #9eb0c7;
                font-size: 12px;
            }
        }
    }
</style>
