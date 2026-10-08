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
                :formatter="formatter"
                :min="config.pointInfo.min.z"
                :max="config.heightRange[1] || config.pointInfo.max.z"
                :step="0.1"
                style="width: 60px"
            ></a-input-number>
            <span>~</span>
            <a-input-number
                v-model:value="config.heightRange[1]"
                size="small"
                @change="update"
                @blur="onBlur"
                :formatter="formatter"
                :min="config.heightRange[0] || config.pointInfo.min.z"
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
    import * as _ from 'lodash';
    import * as locale from './lang';
    import { getEditorRoi, setEditorRoi } from '../../common/roi';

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

    function formatter(value: any) {
        let n = ('' + value).split('.');
        if (n[1] && n[1].length > 1) {
            return Number(value).toFixed(1);
        } else {
            return value;
        }
    }
    function verify() {
        const heightRange = config.heightRange;
        if (!heightRange[0]) {
            heightRange[0] = 0.0;
        }
        if (!heightRange[1]) {
            heightRange[1] = config.pointInfo.max.z;
        }
    }
    function onBlur() {
        verify();
        update();
    }
    function onReset() {
        config.heightRange[0] = config.pointInfo.min.z;
        config.heightRange[1] = config.pointInfo.max.z;
        update();
    }
    const onRoiChange = _.debounce(() => {
        setEditorRoi(editor, {
            forward: Number(roi.forward) || 1,
            backward: Number(roi.backward) || 1,
            left: Number(roi.left) || 1,
            right: Number(roi.right) || 1,
        });
    }, 200);

    const update = _.debounce(() => {
        const heightRange = config.heightRange;
        if (isNaN(heightRange[0]) || isNaN(heightRange[1])) return;
        let points = editor.pc.groupPoints.children[0] as THREE.Points;
        let material = points.material as PointsMaterial;
        let option = {} as any;
        option.heightRange = new THREE.Vector2().fromArray(heightRange);
        material.setUniforms(option);
        editor.pc.render();
    }, 300);

    // Initial ROI fence
    setEditorRoi(editor, { ...roi });
</script>
<style lang="less">
    .main-view-setting {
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
