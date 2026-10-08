<template>
    <div>
        <!-- <div v-show="state.attrs.length > 0"> -->
        <!-- <div class="sub-header" style="position: relative">
            <span>{{ $$('attributes-title') }}</span>
            <div class="copy-attr" v-show="state.classType && canEdit()">
                <NodeCollapseOutlined
                    class="icon"
                    @click="onCopy('attr-from')"
                    :title="$$('attr-copy-from')"
                />
            </div>
        </div> -->
        <!-- <div
            class="class-msg-box"
            v-if="state.showMsgType === 'attr-from' || state.showMsgType === 'attr-to'"
        >
            <div class="content-wrap">
                <template v-if="state.showMsgType === 'attr-from'">
                    <div>{{ $$('attr-from-title') }}</div>
                    <div style="margin-top: 10px">
                        <span style="margin-right: 10px">{{ $$('attr-from-object') }}</span>
                        <a-select
                            show-search
                            animation="no"
                            style="width: 140px"
                            :options="iState.trackNameAddIds"
                            optionFilterProp="label"
                            v-model:value="iState.trackNameAddId"
                        >
                        </a-select>
                        <a-input
                            size="small"
                            style="width: 140px"
                            disabled
                            v-model:value="iState.trackId"
                            placeholder=""
                        />
                        <SubnodeOutlined title="Pick" @click="onPick" class="pick" />
                    </div>
                </template>
                <template v-if="state.showMsgType === 'attr-to'">
                    <div>{{ $$('attr-to-title') }}</div>
                    <div style="color: #d89614">{{ $$('attr-to-tip') }}</div>
                    <div class="slide-wrap">
                        <span style="margin-right: 10px" class="title">
                            {{ $$('attr-to-from', { n: iState.range[0] }) }}
                        </span>
                        <a-slider
                            range
                            v-model:value="iState.range"
                            :min="1"
                            :max="iState.frames"
                        />
                        <span style="margin-left: 10px" class="title">
                            {{ $$('attr-to-to', { n: iState.range[1] }) }}
                        </span>
                    </div>
                </template>
            </div>
            <div class="btn">
                <a-button style="margin-right: 10px" @click="onCancel">{{
                    $$('btn-title-cancel')
                }}</a-button>
                <a-button
                    type="primary"
                    @click="onOk"
                    :disabled="state.showMsgType === 'attr-from' && !iState.trackId"
                >
                    {{ $$('btn-title-copy') }}</a-button
                >
            </div>
        </div> -->
        <div class="attr-container">
            <div class="attr-scope-block" v-if="instanceAttrs.length">
                <div class="attr-scope-title">实例级属性</div>
                <div
                    class="attr-item"
                    v-for="item in instanceAttrs"
                    :key="state.objectId + state.classType + item.id + '-inst'"
                    :class="{ 'attr-inherited': isInherited(item) }"
                >
                    <AttrValue v-if="isAttrVisible(item)" @change="onAttChange" :item="item" />
                    <div v-if="isInherited(item)" class="inherit-tip">继承自上一帧，请确认</div>
                </div>
            </div>
            <div class="attr-scope-block" v-if="frameAttrs.length">
                <div class="attr-scope-title">帧级属性</div>
                <div
                    class="attr-item"
                    v-for="item in frameAttrs"
                    :key="state.objectId + state.classType + item.id + '-frame'"
                    :class="{ 'attr-inherited': isInherited(item) }"
                >
                    <AttrValue v-if="isAttrVisible(item)" @change="onAttChange" :item="item" />
                    <div v-if="isInherited(item)" class="inherit-tip">继承自上一帧，请确认</div>
                </div>
            </div>
            <div
                class="attr-item"
                v-for="item in otherAttrs"
                :key="state.objectId + state.classType + item.id"
                :class="{ 'attr-inherited': isInherited(item) }"
            >
                <AttrValue v-if="isAttrVisible(item)" @change="onAttChange" :item="item" />
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
    import { IState } from './type';
    import { computed, reactive, watch } from 'vue';
    import AttrValue from './AttrValue.vue';
    import { AttrType, IAttr, utils } from 'pc-editor';
    import {
        SubnodeOutlined,
        NodeExpandOutlined,
        NodeCollapseOutlined,
    } from '@ant-design/icons-vue';
    import { Box } from 'pc-render';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';
    import useUI from '../../hook/useUI';
    import useControl from './useControl';

    interface IProps {
        state: IState;
    }
    interface IOption {
        label: string;
        value: string;
    }
    // ***************Props and Emits***************
    let emit = defineEmits(['copy-from', 'change']);
    let props = defineProps<IProps>();
    // *********************************************
    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);
    let { canEdit } = useUI();
    let control = useControl();
    let attrMap = {} as Record<string, IAttr>;
    let TState = editor.state;
    let iState = reactive({
        trackId: '',
        trackNameAddId: '',
        frames: 1,
        range: [0, 1],
        trackNameAddIds: [] as IOption[],
    });
    const fixedAttrKeys = ['occlusion', 'confidence', '遮挡', '置信度'];
    const FRAME_NAMES = new Set([
        'occlusion',
        'truncation',
        'motion_status',
        'doubtful',
        'occ',
        'trunc',
        'motion',
        'doubt',
    ]);
    const customAttrs = computed(() => {
        return props.state.attrs.filter((attr) => !isFixedAttr(attr));
    });
    function attrScope(attr: IAttr) {
        const scope = (attr as any).scope;
        if (scope === 'instance' || scope === 'frame') return scope;
        if (FRAME_NAMES.has(attr.name) || FRAME_NAMES.has(attr.id) || FRAME_NAMES.has(attr.key)) {
            return 'frame';
        }
        return 'instance';
    }
    const instanceAttrs = computed(() => customAttrs.value.filter((a) => attrScope(a) === 'instance'));
    const frameAttrs = computed(() => customAttrs.value.filter((a) => attrScope(a) === 'frame'));
    const otherAttrs = computed(() => []);
    function isInherited(attr: IAttr) {
        const inherited = ((props.state as any).inheritedAttrs || []) as string[];
        return inherited.includes(attr.id) || inherited.includes(attr.name) || inherited.includes(attr.key);
    }

    function onCopy(type: 'attr-from') {
        let { frames } = editor.state;
        if (type === 'attr-from') {
            updateTrackIds();
        }
        props.state.showMsgType = type;
        iState.trackNameAddId = '';
        iState.range = [1, frames.length];
        iState.frames = frames.length;
    }
    function getTrackId(str: string) {
        const regResult = str.split(/[\(\)]/);
        let trackId = '';
        let trackName = '';

        if (regResult[0]) {
            trackName = regResult[0];
        }
        if (regResult[1]) {
            trackId = regResult[1];
        }
        return {
            trackId,
            trackName,
        };
    }
    function updateTrackIds() {
        let boxs = editor.pc.getAnnotate3D();
        const exclude = props.state.trackId;
        let option: IOption[] = [];
        const currentClassId =
            editor.getClassType(props.state.classType)?.id || props.state.classType;
        boxs.forEach((box) => {
            const { trackId, trackName, classType, classId } = box.userData;
            const boxClassId = editor.getClassType(classId || classType || '')?.id;
            if (trackId === exclude || boxClassId !== currentClassId) return;
            option.push({
                label: `${trackName} (${trackId})`,
                value: `${trackName}(${trackId})`,
            });
        });
        iState.trackNameAddIds = option;
    }
    watch(
        () => iState.trackNameAddId,
        () => {
            iState.trackId = getTrackId(iState.trackNameAddId).trackId;
        },
    );

    watch(
        () => props.state.attrs,
        () => {
            if (props.state.attrs.length) {
                props.state.attrs.forEach((e) => {
                    attrMap[e.id] = e;
                });
            }
        },
    );

    async function onPick() {
        control.close();
        let box = (await editor.actionManager.execute('pickObject')) as Box;
        control.open();
        // console.log(box);
        if (box) {
            let { trackId, trackName } = box.userData;
            let { classType, classId } = box.userData;
            if (trackId === props.state.trackId) {
                editor.showMsg('warning', $$('attr-from-self'));
                return;
            }

            const currentClassId =
                editor.getClassType(props.state.classType)?.id || props.state.classType;
            const boxClassId = editor.getClassType(classId || classType || '')?.id;
            if (boxClassId !== currentClassId) {
                editor.showMsg('warning', $$('attr-from-different-class'));
                return;
            }
            iState.trackNameAddId = `${trackName}(${trackId})`;
            // iState.trackId = box.userData.trackId;
        }
    }

    function onAttChange(...args: any[]) {
        emit('change', ...args);
    }

    function onCancel() {
        props.state.showMsgType = '';
    }

    function onOk() {
        if (props.state.showMsgType === 'attr-from') {
            emit('copy-from', iState.trackId);
        }
        // else {
        //     emit('copy-to', [iState.range[0] - 1, iState.range[1] - 1]);
        // }

        props.state.showMsgType = '';
    }
    function isItemVisible(attr: IAttr): boolean {
        let parentAttr = attrMap[attr.parent];
        return parentAttr.type !== AttrType.MULTI_SELECTION
            ? parentAttr.value === attr.parentValue
            : (parentAttr.value as any[]).indexOf(attr.parentValue) >= 0;
    }

    function isAttrVisible(attr: IAttr): boolean {
        if (!attr.parent) return true;
        let parentAttr = attrMap[attr.parent];
        return isItemVisible(attr) && isAttrVisible(parentAttr);
    }

    function isFixedAttr(attr: IAttr) {
        return [attr.id, attr.key, attr.name, attr.label]
            .filter(Boolean)
            .some((value) => fixedAttrKeys.includes(String(value).toLowerCase()));
    }
</script>

<style lang="less" scoped>
    .attr-scope-block {
        margin-bottom: 10px;
    }
    .attr-scope-title {
        font-size: 12px;
        color: #8fa4c2;
        margin: 6px 0 8px;
        letter-spacing: 0.5px;
    }
    .attr-inherited {
        outline: 1px solid rgba(250, 173, 20, 0.75);
        border-radius: 4px;
        padding: 4px 6px 2px;
        background: rgba(250, 173, 20, 0.08);
        margin-bottom: 6px;
    }
    .inherit-tip {
        color: #faad14;
        font-size: 11px;
        margin: -2px 0 6px;
    }
    .copy-attr {
        position: absolute;
        right: 10px;

        // margin-left: 10px;
        .icon {
            cursor: pointer;
            font-size: 18px;
            margin-left: 10px;
        }
    }

    .slide-wrap {
        position: relative;
        padding-left: 5px;
        margin-top: 10px;

        .ant-slider {
            margin: 0px;
            display: inline-block;
            width: 130px;
            vertical-align: middle;
        }

        .title {
            vertical-align: middle;
            color: inherit;
        }
    }
</style>
