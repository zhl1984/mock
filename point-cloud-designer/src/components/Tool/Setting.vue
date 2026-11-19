<template>
    <div class="setting" role="dialog" :aria-label="$$('setting_workspace')">
        <header class="pcs-title">{{ $$('setting_title') }}</header>
        <section class="pcs-section"><AnnotationRangeSettings /></section>
        <section class="pcs-section">
            <h3>{{ $$('setting_pointview') }}</h3>
            <div class="pcs-row">
                <span>{{ $$('setting_backgroundColor') }}</span>
                <div class="pcs-controls">
                    <a-tooltip trigger="click" placement="topLeft">
                        <template #title>
                            <color-picker
                                :isWidget="true"
                                pickerType="chrome"
                                useType="pure"
                                :disableAlpha="true"
                                :disableHistory="true"
                                v-model:pureColor="iState.backgroudColor"
                                @pureColorChange="updateBackgroundColor"
                            />
                        </template>
                        <button
                            type="button"
                            class="pcs-color-swatch"
                            :aria-label="$$('setting_backgroundColor')"
                            :style="{ background: iState.backgroudColor }"
                        ></button>
                    </a-tooltip>
                </div>
            </div>
            <div class="pcs-slider-row">
                <label id="pcs-size-label"
                    >{{ $$('setting_pointsize') }}<kbd class="pcs-hotkey">+ -</kbd></label
                >
                <a-slider
                    v-model:value="config.pointSize"
                    :tip-formatter="formatter"
                    :min="0.1"
                    :max="10"
                    :step="0.1"
                    :aria-label="$$('setting_pointsize')"
                    @change="() => update('pointSize')"
                />
                <output aria-labelledby="pcs-size-label">{{ config.pointSize }}</output>
            </div>
            <div class="pcs-slider-row">
                <label id="pcs-brightness-label">{{ $$('setting_brightness') }}</label>
                <a-slider
                    v-model:value="config.brightness"
                    :tip-formatter="formatter"
                    :min="0.1"
                    :max="2"
                    :step="0.1"
                    :aria-label="$$('setting_brightness')"
                    @change="() => update('brightness')"
                />
                <output aria-labelledby="pcs-brightness-label">{{ config.brightness }}</output>
            </div>
            <div class="pcs-row pcs-color-mode">
                <span>{{ $$('setting_pointcolor') }}</span>
                <a-radio-group v-model:value="config.pointColorMode" size="small">
                    <a-radio-button :value="ColorModeEnum.PURE">{{
                        $$('setting_colorsingle')
                    }}</a-radio-button>
                    <a-radio-button :value="ColorModeEnum.HEIGHT">{{
                        $$('setting_colorheight')
                    }}</a-radio-button>
                    <a-radio-button v-if="config.pointInfo.hasRGB" :value="ColorModeEnum.RGB"
                        >RGB</a-radio-button
                    >
                </a-radio-group>
            </div>
            <ColorSlider />
            <template v-if="config.pointInfo.hasIntensity">
                <div class="pcs-row">
                    <span>{{ $$('setting_colorintensity') }}</span>
                    <a-switch
                        v-model:checked="config.openIntensity"
                        size="small"
                        :aria-label="$$('setting_colorintensity')"
                    />
                </div>
                <div class="pcs-range-inputs">
                    <a-input-number
                        v-model:value="config.pointIntensity[0]"
                        size="small"
                        :min="0"
                        :max="255"
                    />
                    <span>~</span>
                    <a-input-number
                        v-model:value="config.pointIntensity[1]"
                        size="small"
                        :min="0"
                        :max="255"
                    />
                    <a-button
                        class="pcs-reset-icon"
                        :title="$$('setting_pointreset')"
                        :aria-label="$$('setting_pointreset')"
                        size="small"
                        @click="onResetIntensity"
                        ><RetweetOutlined
                    /></a-button>
                </div>
                <a-slider
                    class="pcs-range-slider"
                    range
                    v-model:value="config.pointIntensity"
                    :min="0"
                    :max="255"
                    :step="0.1"
                    :aria-label="$$('setting_colorintensity')"
                />
            </template>
        </section>
        <section v-if="!_config.noUtility" class="pcs-section">
            <h3>{{ $$('utility') }}</h3>
            <div class="pcs-row">
                <span>{{ $$('setting_image_hover_guide') }} <kbd class="pcs-hotkey">Y</kbd></span>
                <a-switch
                    v-model:checked="config.showImageHoverGuide"
                    size="small"
                    :aria-label="$$('setting_image_hover_guide')"
                />
            </div>
            <div class="pcs-row">
                <span>{{ $$('measure') }}</span>
                <a-switch
                    v-model:checked="iState.measureOpen"
                    @change="onMeasureSwitch"
                    size="small"
                    :aria-label="$$('measure')"
                />
            </div>
            <div
                v-for="item in iState.measureConfig"
                :key="item.id"
                class="pcs-row pcs-measure-row"
            >
                <span>{{ $$('measure_radius') }}</span>
                <a-input-number
                    size="small"
                    :min="0"
                    :max="999"
                    @change="() => updateMeasure(item.id)"
                    v-model:value="item.radius"
                />
                <a-button
                    class="pcs-reset-icon"
                    size="small"
                    :aria-label="$$('setting_delete_measure')"
                    @click="() => delMeasure(item.id)"
                    ><DeleteOutlined
                /></a-button>
            </div>
            <a-button class="pcs-add-measure" size="small" @click="addMeasure"
                ><template #icon><PlusOutlined /></template>{{ $$('measure_add') }}</a-button
            >
        </section>
        <section class="pcs-section">
            <h3>{{ $$('setting_results') }}</h3>
            <div class="pcs-row">
                <span>{{ $$('setting_only_selected') }} <kbd class="pcs-hotkey">N</kbd></span>
                <a-switch
                    v-model:checked="config.onlySelected"
                    size="small"
                    :aria-label="$$('setting_only_selected')"
                />
            </div>
            <div class="pcs-row">
                <span>{{ $$('setting_show_labels') }} <kbd class="pcs-hotkey">M</kbd></span>
                <div class="pcs-controls">
                    <button
                        type="button"
                        class="pcs-label-settings"
                        :aria-label="$$('setting_label_settings')"
                        :title="$$('setting_label_settings')"
                        @click="emit('labelSettings')"
                        ><SettingOutlined
                    /></button>
                    <a-switch
                        v-model:checked="config.showLabel"
                        size="small"
                        :aria-label="$$('setting_show_labels')"
                        @change="redrawLabels"
                    />
                </div>
            </div>
        </section>
        <section class="pcs-section">
            <h3>{{ $$('setting_other') }}</h3>
            <div class="pcs-row">
                <span>{{ $$('setting_qc_mode') }}</span>
                <a-switch
                    :checked="isQcMode"
                    size="small"
                    :disabled="clearDisabled || qcBusy"
                    :aria-label="$$('setting_qc_mode')"
                    @change="handleQcModeChange"
                />
            </div>
            <div v-if="state.isSeriesFrame" class="pcs-row">
                <span>{{ $$('setting_timeline') }}</span>
                <a-switch
                    v-model:checked="config.showTimeline"
                    :aria-label="$$('setting_timeline')"
                    size="small"
                />
            </div>
            <a-button
                class="pcs-clear"
                :disabled="clearDisabled || qcBusy"
                :loading="clearPending"
                @click="onClearAllData"
                >{{ $$('setting_clear_all') }}</a-button
            >
        </section>
    </div>
</template>

<script setup lang="ts">
    import { watch, onMounted, reactive, ref, computed } from 'vue';
    import * as THREE from 'three';
    import { DeleteOutlined, PlusOutlined, SettingOutlined } from '@ant-design/icons-vue';
    // import { getColorRange } from '../../utils';
    import * as _ from 'lodash';
    import { useInjectState, useInjectEditor } from '../../state';
    // import useRenderConfig from '../hook/useRenderConfig';
    import { RetweetOutlined } from '@ant-design/icons-vue';
    import { PointsMaterial, Event, Image2DRenderView } from 'pc-render';
    // import useLang from '../../hook/useLang';
    import * as locale from './lang';
    import { IConfig } from './useTool';
    import ColorSlider from './colorSlider.vue';
    import AnnotationRangeSettings from '../MainView/setting.vue';
    import { ColorModeEnum, StatusType } from 'pc-editor';
    import {
        clearDemoTaskData,
        getDemoTaskClipIds,
        getInitialDemoUrl,
    } from '../../common/clearDemoData';
    import { clearPointCloudQcMock } from '../../../../src/api/point-cloud-qc-mock';
    import modes from '../../config/mode';
    import useQcComments from '../Qc/useQcComments';
    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);
    let pc = editor.pc;
    let state = useInjectState();
    let config = state.config;
    const { isQcMode, busy: qcBusy } = useQcComments();
    const clearPending = ref(false);
    const clearDisabled = computed(
        () =>
            clearPending.value ||
            state.status !== StatusType.Default ||
            state.frameIndex < 0 ||
            editor.bsState.saving ||
            editor.bsState.submitting,
    );

    /** 切换工作模式同步权限、快捷键与旧查询状态，保留当前帧和对象。 */
    function handleQcModeChange(checked: boolean | string | number): void {
        if (clearDisabled.value || qcBusy.value) return;
        const qcMode = Boolean(checked);
        editor.actionManager.stopCurrentAction();
        editor.toggleTranslate(false);
        config.activeTranslate = false;
        editor.bsState.qcMode = qcMode;
        editor.bsState.query.mode = qcMode ? 'qc' : 'annotate';
        editor.bsState.query.workbench = qcMode ? 'qc' : 'annotate';
        editor.setMode(qcMode ? modes.qc : modes.execute);
        editor.pc.render();
    }

    /** Confirm once before discarding all samples; cancellation leaves the workspace untouched. */
    async function onClearAllData(): Promise<void> {
        clearPending.value = true;
        const confirmed = await editor
            .showConfirm({
                title: $$('setting_clear_title'),
                subTitle: $$('setting_clear_description'),
                okText: $$('setting_clear_confirm'),
                cancelText: $$('setting_clear_cancel'),
                okDanger: true,
                centered: true,
            })
            .then(
                () => true,
                () => false,
            );
        // Cancelling is an expected action, not a storage or application failure.
        if (!confirmed) {
            clearPending.value = false;
            return;
        }
        try {
            const manager = editor.businessManager;
            const restoreComments = await clearPointCloudQcMock(
                manager.datasetKey,
                getDemoTaskClipIds(manager.clips),
            );
            try {
                clearDemoTaskData(window.localStorage, manager.datasetKey, manager.clips);
            } catch (error) {
                await restoreComments();
                throw error;
            }
            // Prevent autosave and the unsaved-change unload prompt from restoring discarded work.
            editor.state.frames.forEach((frame) => {
                frame.needSave = false;
            });
            window.location.replace(getInitialDemoUrl(window.location.href));
        } catch (error) {
            clearPending.value = false;
            editor.handleErr(error, $$('setting_clear_failed'));
        }
    }
    const props = defineProps<{
        config?: IConfig;
    }>();
    const _config = computed(() => {
        return Object.assign({} as IConfig, props.config || {});
    });
    let countId = 0;
    interface IMeasure {
        id: number;
        radius: number;
    }

    // ***************Props and Emits***************
    const emit = defineEmits(['close', 'labelSettings']);

    /** 与 M 快捷键共用显示状态，切换后立即刷新画布文字。 */
    function redrawLabels(): void {
        editor.pc.render();
    }

    // *********************************************
    const formatter = (value: number) => {
        return value.toFixed(2);
    };
    const iState = reactive({
        colorCodeBg: 'transparent',
        focusOne: false,
        measureOpen: false,
        measureConfig: [] as IMeasure[],
        backgroudColor: '#000',
    });
    onMounted(() => {
        onMeasureSwitch();
    });
    function onMeasureSwitch() {
        if (props.config?.noUtility) return;
        editor.pc.groupTrack.visible = iState.measureOpen;
        editor.pc.render();
    }
    function addMeasure() {
        if (props.config?.noUtility) return;
        const measureLine = {
            id: countId++,
            radius: 50,
        };
        iState.measureConfig.push(measureLine);
        editor.viewManager.addTrackCircle(measureLine.radius, {
            id: measureLine.id,
        });
    }
    function delMeasure(id: number) {
        if (props.config?.noUtility) return;
        iState.measureConfig = iState.measureConfig.filter((item: IMeasure) => item.id !== id);
        editor.viewManager.delTrackCircle(id);
    }
    const updateMeasure = _.debounce((id: number) => {
        const item = iState.measureConfig.find((item: IMeasure) => item.id === id);
        if (item && isFinite(item.radius)) {
            editor.viewManager.updateTrackCircle(id, item.radius);
        }
    }, 200);
    const updateBackgroundColor = _.throttle(() => {
        editor.viewManager.updateBackgroundColor(iState.backgroudColor || '#000');
    }, 100);

    let update = _.throttle((type: string) => {
        let points = pc.groupPoints.children[0] as THREE.Points;
        let material = points.material as PointsMaterial;
        let options = {} as any;
        switch (type) {
            case 'pointSize':
                options.pointSize = config.pointSize * 10;
                break;
            case 'colorType':
                options.colorMode = config.pointColorMode || 0;
                break;
            case 'intensity':
                options.openIntensity = config.openIntensity ? 1.0 : -1.0;
                break;
            case 'brightness':
                options.brightness = config.brightness;
                break;
            case 'intensityRange':
                options.intensityRange = new THREE.Vector2(
                    config.pointIntensity[0],
                    config.pointIntensity[1],
                );
                break;
        }

        material.setUniforms(options);
        pc.render();
        // console.log('update config', type, options);
    }, 200);

    function onResetIntensity() {
        config.pointIntensity = [0, 255];
    }
    watch(
        () => config.pointColorMode,
        () => {
            update('colorType');
        },
    );

    watch(
        () => [config.pointIntensity[0], config.pointIntensity[1]],
        () => {
            update('intensityRange');
        },
    );

    watch(
        () => config.openIntensity,
        () => {
            update('intensity');
        },
    );

    watch(
        () => [
            config.renderBox,
            config.renderRect,
            config.renderProjectBox,
            config.renderProjectPoint,
        ],
        () => {
            pc.renderViews.forEach((view) => {
                if (view instanceof Image2DRenderView) {
                    view.renderBox = config.renderProjectBox && state.config.projectMap3d;
                    view.renderRect = config.renderRect && state.config.projectPoint4;
                    view.renderBox2D = config.renderBox && state.config.projectPoint8;
                    if (view.name === state.config.singleViewPrefix) {
                        view.renderPoints = config.renderProjectPoint;
                    }
                }
            });
            pc.render();
        },
    );

    // function

    function onClose() {
        emit('close');
    }
</script>

<style lang="less">
    // The 3D app uses Ant 2; keep the Ant 4 settings geometry and palette local to this popover.
    .pc-workbench-settings-popover .setting {
        box-sizing: border-box;
        width: 264px;
        max-width: calc(100vw - 96px);
        color: #dce6f5;
        font-size: 0.8125rem;
        line-height: 1.5714286;
        .pcs-title {
            padding-bottom: 12px;
            border-bottom: 1px solid var(--pc-settings-border);
            text-align: center;
            font-size: 1rem;
            font-weight: 400;
            line-height: 1.5714286;
        }
        .pcs-section {
            padding: 12px 0;
        }
        .pcs-section + .pcs-section {
            border-top: 1px solid var(--pc-settings-border);
        }
        .pcs-section:last-child {
            padding-bottom: 0;
        }
        .pcs-section h3 {
            margin: 0 0 4px;
            color: inherit;
            font-size: inherit;
            font-weight: 600;
            line-height: inherit;
        }
        .pcs-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            min-height: 34px;
            padding-left: 8px;
            gap: 24px;
        }
        .pcs-slider-row {
            display: grid;
            grid-template-columns: 84px minmax(0, 1fr) 38px;
            align-items: center;
            gap: 8px;
            min-height: 34px;
            > label {
                padding-left: 8px;
            }
            output {
                text-align: right;
                font-variant-numeric: tabular-nums;
            }
            .ant-slider {
                margin: 10px 5px;
            }
        }
        .pcs-controls {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .pcs-label-settings {
            display: grid;
            width: 24px;
            height: 24px;
            padding: 0;
            place-items: center;
            border: 0;
            border-radius: 4px;
            background: transparent;
            color: #a7b5c9;
            cursor: pointer;
            font-size: 1rem;
            &:hover,
            &:focus-visible {
                color: #4096ff;
                background: #101c2d;
            }
        }
        .pcs-hotkey {
            margin-left: 8px;
            color: #8798b1;
            font: inherit;
        }
        .pcs-color-swatch {
            width: 16px;
            height: 16px;
            padding: 0;
            border: 1px solid #dce6f5;
            cursor: pointer;
        }
        .pcs-color-mode {
            flex-wrap: wrap;
            gap: 4px 12px;
        }
        .pcs-range-inputs {
            display: flex;
            align-items: center;
            gap: 8px;
            min-height: 34px;
            padding-left: 8px;
            .ant-input-number {
                flex: 1;
                min-width: 0;
                width: 0;
            }
        }
        .pcs-range-slider {
            margin: 10px 5px 10px 13px;
        }
        .pcs-measure-row {
            gap: 8px;
            > span {
                flex: 1;
            }
            .ant-input-number {
                width: 80px;
            }
        }
        .pcs-add-measure {
            width: 100%;
            margin-top: 8px;
        }
        .ant-btn.pcs-clear {
            width: 100%;
            height: 32px;
            margin-top: 12px;
            border-radius: 6px;
        }
        .ant-switch {
            background: #494f59;
            min-width: 28px;
        }
        .ant-switch-checked {
            background: #1677ff;
        }
        .ant-switch-handle::before {
            background: #fff;
        }
        .ant-input-number,
        .ant-radio-button-wrapper,
        .ant-btn {
            background: #0b1220;
            border-color: #2a405d;
            color: inherit;
            font-size: inherit;
            box-shadow: none;
        }
        .ant-input-number {
            border-radius: 4px;
        }
        .ant-input-number-input {
            color: inherit;
            font-family: inherit;
        }
        .ant-input-number-handler-wrap {
            background: #0f1726;
        }
        .ant-input-number-handler {
            border-color: #2a405d;
        }
        .ant-input-number-handler .anticon {
            color: #dce6f5;
        }
        .ant-btn {
            border-radius: 4px;
        }
        .ant-btn > span {
            vertical-align: baseline;
        }
        .ant-btn:hover:not(:disabled),
        .ant-btn:focus-visible {
            color: #4096ff;
            border-color: #4096ff;
        }
        .ant-btn:disabled {
            color: #4f5d72;
        }
        .ant-btn.pcs-reset-icon {
            display: grid;
            width: 24px;
            height: 24px;
            padding: 0;
            place-items: center;
            border-color: transparent;
            background: transparent;
        }
        .ant-radio-group {
            display: inline-flex;
        }
        .ant-radio-button-wrapper {
            padding: 0 10px;
        }
        .ant-radio-button-wrapper:first-child {
            border-radius: 4px 0 0 4px;
        }
        .ant-radio-button-wrapper:last-child {
            border-radius: 0 4px 4px 0;
        }
        .ant-radio-button-wrapper::before {
            background: #2a405d;
        }
        .ant-radio-button-wrapper-checked:not(.ant-radio-button-wrapper-disabled) {
            background: #0b1220;
            color: #1677ff;
            border-color: #1677ff;
        }
        .ant-slider-rail {
            background: #3b4657;
        }
        .ant-slider:hover .ant-slider-rail {
            background: #4b596d;
        }
        .ant-slider-track {
            background: #1677ff;
        }
        .ant-slider-handle {
            background: #fff;
            border: 2px solid #1677ff;
        }
        .ant-slider:hover .ant-slider-track {
            background: #4096ff;
        }
        .ant-slider:hover .ant-slider-handle {
            border-color: #4096ff;
        }
    }
</style>
