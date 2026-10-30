<template>
    <div class="setting" role="dialog" :aria-label="$$('setting_workspace')">
        <div class="wrap">
            <AnnotationRangeSettings />
            <!-- image -->
            <div class="title2">
                <span style="vertical-align: middle; margin-right: 10px">{{
                    $$('setting_imgview')
                }}</span>
                <!-- <div class="divider"></div> -->
            </div>
            <div class="wrap">
                <div style="padding: 6px 0px">
                    <a-checkbox
                        v-if="state.config.projectPoint4"
                        v-model:checked="state.config.renderRect"
                        >{{ $$('setting_rect') }}</a-checkbox
                    >
                    <a-checkbox
                        v-if="state.config.projectPoint8"
                        v-model:checked="state.config.renderBox"
                        >{{ $$('setting_box') }}</a-checkbox
                    >

                    <a-checkbox
                        v-if="state.config.projectMap3d"
                        v-model:checked="state.config.renderProjectBox"
                        >{{ $$('setting_projectbox') }}</a-checkbox
                    >
                    <a-checkbox v-model:checked="state.config.renderProjectPoint">{{
                        $$('setting_projectpoint')
                    }}</a-checkbox>
                </div>
            </div>
            <!-- pointCloud background color-->
            <div class="title2">
                <span style="vertical-align: middle; margin-right: 10px">{{
                    $$('setting_backgroundColor')
                }}</span>
                <!-- <div class="divider"></div> -->
            </div>
            <div class="wrap">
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
                    <div
                        style="
                            height: 16px;
                            display: inline-block;
                            width: 16px;
                            border: 1px solid white;
                        "
                        :style="{ background: iState.backgroudColor }"
                    ></div>
                </a-tooltip>
                <a-button type="dashed" class="reset" size="small" @click="onResetBg">{{
                    $$('setting_pointreset')
                }}</a-button>
            </div>
            <!-- show point -->
            <div class="title2">
                <span style="vertical-align: middle; margin-right: 10px">{{
                    $$('setting_pointview')
                }}</span>
                <!-- <div class="divider"></div> -->
            </div>
            <div class="wrap">
                <div class="title3"
                    >{{ $$('setting_pointsize')
                    }}<a-button type="dashed" class="reset" size="small" @click="onResetSize">{{
                        $$('setting_pointreset')
                    }}</a-button>
                </div>
                <a-slider
                    style="width: 200px; margin: 0px; margin-top: 5px"
                    v-model:value="config.pointSize"
                    :tip-formatter="formatter"
                    :min="1"
                    :max="10"
                    :step="0.1"
                    @change="() => update('pointSize')"
                />
                <div class="title3"
                    >{{ $$('setting_brightness')
                    }}<a-button
                        type="dashed"
                        class="reset"
                        size="small"
                        @click="onResetBrightness"
                        >{{ $$('setting_pointreset') }}</a-button
                    >
                </div>
                <a-slider
                    style="width: 200px; margin: 0px; margin-top: 5px"
                    v-model:value="config.brightness"
                    :tip-formatter="formatter"
                    :min="0.1"
                    :max="2"
                    :step="0.1"
                    @change="() => update('brightness')"
                />
            </div>
            <div class="wrap">
                <div class="title3"
                    >{{ $$('setting_pointcolor') }}
                    <br />
                    <a-radio-group
                        v-model:value="config.pointColorMode"
                        size="small"
                        style="font-size: 12px; margin-top: 5px"
                    >
                        <a-radio-button
                            style="width: 80px; text-align: center"
                            :value="ColorModeEnum.PURE"
                        >
                            {{ $$('setting_colorsingle') }}
                        </a-radio-button>
                        <a-radio-button
                            style="width: 80px; text-align: center"
                            :value="ColorModeEnum.HEIGHT"
                        >
                            {{ $$('setting_colorheight') }}
                        </a-radio-button>

                        <a-radio-button
                            v-if="config.pointInfo.hasRGB"
                            style="width: 100px; text-align: center"
                            :value="ColorModeEnum.RGB"
                        >
                            {{ 'RGB' }}
                        </a-radio-button>
                    </a-radio-group>
                </div>
            </div>
            <ColorSlider />
            <div class="wrap" v-if="config.pointInfo.hasIntensity">
                <div class="title3"
                    >{{ $$('setting_colorintensity') }}
                    <a-switch
                        size="small"
                        style="margin-top: 5px; float: right"
                        v-model:checked="state.config.openIntensity"
                    />
                </div>
                <div class="title3" style="padding-top: 10px">
                    <a-input-number
                        v-model:value="config.pointIntensity[0]"
                        size="small"
                        :min="0"
                        :max="255"
                        style="width: 80px"
                    ></a-input-number>
                    <a-input-number
                        v-model:value="config.pointIntensity[1]"
                        size="small"
                        :min="0"
                        :max="255"
                        style="width: 80px"
                    ></a-input-number>
                    <a-button
                        :title="$$('setting_pointreset')"
                        size="small"
                        style="border: none"
                        @click="onResetIntensity"
                    >
                        <template #icon>
                            <RetweetOutlined />
                        </template>
                    </a-button>
                </div>
                <div style="margin: 5px 0 0 5px; margin-top: 5px; width: 180px" class="title3">
                    <a-slider
                        range
                        v-model:value="config.pointIntensity"
                        :min="0"
                        :max="255"
                        :step="0.1"
                    />
                </div>
            </div>
            <div class="title2" v-if="!_config.noUtility">
                <span style="vertical-align: middle; margin-right: 10px">{{ $$('utility') }}</span>
                <!-- <div class="divider"></div> -->
            </div>
            <div class="wrap" v-if="!_config.noUtility">
                <div class="title3"
                    >{{ $$('measure') }}
                    <a-switch
                        v-model:checked="iState.measureOpen"
                        @change="onMeasureSwitch"
                        size="small"
                        style="float: right; margin-top: 5px"
                    />
                </div>
                <div v-for="item in iState.measureConfig" :key="item.id" class="title3">
                    {{ $$('measure_radius') }}
                    <a-button
                        size="small"
                        @click="() => delMeasure(item.id)"
                        style="float: right; border: none"
                    >
                        <template #icon>
                            <DeleteOutlined />
                        </template>
                    </a-button>
                    <a-input-number
                        style="width: 100px; float: right"
                        size="small"
                        :min="0"
                        :max="999"
                        @change="() => updateMeasure(item.id)"
                        v-model:value="item.radius"
                    />
                </div>
                <div class="title3">
                    <a-button size="small" style="width: 100%" @click="addMeasure">
                        <template #icon>
                            <PlusOutlined />
                        </template>
                        {{ $$('measure_add') }}
                    </a-button>
                </div>
            </div>
            <div class="pc-setting-reset">
                <a-button
                    :disabled="clearDisabled || qcBusy"
                    :loading="clearPending"
                    @click="onClearAllData"
                >
                    {{ $$('setting_clear_all') }}
                </a-button>
            </div>
            <div class="pc-setting-bottom-settings">
                <div class="pc-setting-mode-row">
                    <span>{{ $$('setting_qc_mode') }}</span>
                    <a-switch
                        :checked="isQcMode"
                        size="small"
                        :disabled="clearDisabled || qcBusy"
                        :aria-label="$$('setting_qc_mode')"
                        @change="handleQcModeChange"
                    />
                </div>
                <div class="pc-setting-mode-row" v-if="state.isSeriesFrame">
                    {{ $$('setting_timeline') }}
                    <a-switch
                        v-model:checked="config.showTimeline"
                        :aria-label="$$('setting_timeline')"
                        size="small"
                    />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { watch, onMounted, reactive, ref, computed } from 'vue';
    import * as THREE from 'three';
    import { DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue';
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
    const emit = defineEmits(['close']);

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
    function onResetBg() {
        iState.backgroudColor = '#000';
        updateBackgroundColor();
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

    function onResetSize() {
        config.pointSize = 0.1;
        update('pointSize');
    }

    function onResetIntensity() {
        config.pointIntensity = [0, 255];
    }
    function onResetBrightness() {
        config.brightness = 1;
        update('brightness');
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
    .setting {
        box-sizing: border-box;
        width: 216px;
        // 外层内容容器统一滚动，避免出现两条滚动条及箭头被裁切。
        max-width: 100%;
        color: #dce6f5;
        font-size: 14px;
        line-height: 22px;
        .wrap {
            padding-left: 0;
        }
        .title2 {
            margin-top: 12px;
            margin-bottom: 8px;
            color: #dce6f5;
            font-size: 13px;
            font-weight: 600;
        }
        .title3 {
            min-height: 32px;
            color: #b7c4d7;
            font-size: 13px;
            line-height: 26px;
        }
        .pc-setting-mode-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            min-height: 40px;
            gap: 24px;
            color: #dce6f5;
            font-size: 13px;
            font-weight: 400;
            line-height: 1.5714286;
        }
        // 模式和时间轴统一置于内容末尾，随面板内部滚动访问。
        .pc-setting-bottom-settings {
            margin-top: 12px;
        }
        .pc-setting-mode-row .ant-switch {
            background: #2a405d;
        }
        .pc-setting-mode-row .ant-switch-checked {
            background: #1677ff;
        }

        .pc-setting-reset {
            margin-top: 12px;
        }

        .pc-setting-reset .ant-btn {
            width: 100%;
            height: 32px;
            border: 1px solid #2a405d;
            border-radius: 6px;
            background: #0b1220;
            color: #dce6f5;
            font-size: 13px;
        }
        .reset {
            border: 1px solid #6d7278;
            color: #6d7278;
            float: right;
            font-size: 12px;
        }
    }
    .setting .ant-switch {
        background: #536076;
    }
    .setting .ant-switch-checked {
        background: #1677ff;
    }
    .setting .ant-checkbox-wrapper {
        margin: 0 10px 10px 0;
        color: #dce6f5;
        font-size: 13px;
    }
    .setting .ant-checkbox-inner {
        background: #0b1220;
        border-color: #2a405d;
        border-radius: 4px;
    }
    .setting .ant-checkbox-checked .ant-checkbox-inner {
        background: #1677ff;
        border-color: #1677ff;
    }
    .setting .ant-input-number,
    .setting .ant-radio-button-wrapper,
    .setting .ant-btn {
        background: #0b1220;
        border-color: #2a405d;
        color: #dce6f5;
    }
    .setting .ant-input-number-input {
        color: #dce6f5;
    }
    .setting .ant-radio-button-wrapper-checked:not(.ant-radio-button-wrapper-disabled) {
        color: #1677ff;
        border-color: #1677ff;
    }
    .setting .ant-slider-track {
        background: #1677ff;
    }
    .setting .ant-slider-handle {
        background: #fff;
        border-color: #1677ff;
    }
    .setting .pc-setting-reset .ant-btn:hover:not(:disabled) {
        color: #4096ff;
        border-color: #4096ff;
    }
</style>
