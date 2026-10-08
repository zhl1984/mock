import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bsContext } from '../../../src/state';
import Header from '../../../src/components/Header/index.vue';
import TimeLineToolbar from '../../../src/components/TimeLine/toolbar.vue';
import EditClassPanel from '../../../src/components/EditClass/index.vue';
import { allItems } from '../../../src/components/Tool/item';

const mocks = vi.hoisted(() => ({
    useHeader: vi.fn(),
    useFlow: vi.fn(),
    useQcComments: vi.fn(),
    useEditClass: vi.fn(),
    useUI: vi.fn(),
}));

vi.mock('../../../src/components/Header/useHeader', () => ({
    default: mocks.useHeader,
}));

vi.mock('../../../src/hook/useFlow', () => ({
    default: mocks.useFlow,
}));

vi.mock('../../../src/components/Qc/useQcComments', () => ({
    default: mocks.useQcComments,
}));

vi.mock('../../../src/components/EditClass/useEditClass', () => ({
    default: mocks.useEditClass,
}));

vi.mock('../../../src/hook/useUI', () => ({
    default: mocks.useUI,
}));

const labels: Record<string, string> = {
    'btn-close': '关闭',
    'btn-undo': '撤销',
    'btn-redo': '重做',
    'btn-submit': '提交',
    'btn-shortcut': '快捷键',
    'btn-full': '全屏',
    'btn-full-exit': '退出全屏',
    'btn-single': '单帧',
    'btn-stack': '叠帧',
    'btn-keyframe': '关键帧',
    'keyframe-title': '标记当前帧为关键帧',
    'stack-tip': '叠帧用于查看标注对象相邻帧位置',
    'quality-title': '质检状态',
    'object-section-title': '对象',
    'predict-class': '模型标签',
    'class-title': '标签',
    'attributes-title': '属性',
    'source-title': '标注来源',
    'annotator-title': '标注人',
    'created-title': '创建时间',
    'occlusion-title': '遮挡',
    'confidence-level-title': '置信度',
    'yes-title': '是',
    'no-title': '否',
    'high-title': '高',
    'medium-title': '中',
    'low-title': '低',
    'no-data': '无数据',
    'cuboid-title': '立体框',
    'qc-object-modal-sub': '针对当前选中对象的质检意见',
};

function t(key: string) {
    return labels[key] || key;
}

function createEditorStub(
    options: { isKeyframe?: boolean; modeName?: string; currentClass?: string } = {},
) {
    return {
        state: {
            isSeriesFrame: true,
            currentClass: options.currentClass || '',
            frames: [
                {
                    id: 'frame-1',
                    isKeyframe: options.isKeyframe ?? false,
                    needSave: false,
                    loadState: 'complete',
                },
            ],
            frameIndex: 0,
            imgViews: [{}],
            config: {
                autoLoad: false,
                showCheckView: false,
                stackMode: false,
            },
            modeConfig: {
                name: options.modeName || 'execute',
                op: 'EXECUTE',
                ui: {},
            },
        },
        bsState: {
            demoClipIndex: 0,
        },
        lang: (key: string) => labels[key] || key,
        bindLocale: () => t,
        blurPage: vi.fn(),
        showMsg: vi.fn(),
        loadFrame: vi.fn(),
        dataResource: {
            setLoadMode: vi.fn(),
            load: vi.fn(),
        },
        dataManager: {
            copyForward: vi.fn(),
            copyBackWard: vi.fn(),
        },
        playManager: {
            interval: 300,
            playing: false,
            play: vi.fn(),
            stop: vi.fn(),
        },
    };
}

function createToolbarState() {
    return {
        tip: vi.fn(),
        _config: {},
        colorMap: {},
        playSpeed: 1,
        playStart: 0,
        play: false,
        animation: 1,
        trackSplitIndex: -1,
        annotationStatus: [],
        showAnnotation: false,
        trackTargetLine: { trackId: '', trackName: '', list: [] },
        trackList: [],
        trackMergeCode: 'ok',
        trackSplitClass: '',
        trackSplitTrackId: '',
        trackMergeErrFrame: [],
        trackMergeResult: { trackId: '', trackName: '', list: [] },
        trackAction: '',
        activeType: {
            classType: undefined,
            modelClass: undefined,
        },
        frameConfig: {
            curFrameIndex: 1,
            interval: 5,
            spanWidth: 18,
        },
    };
}

const antStubs = {
    'a-tooltip': {
        template: '<span><slot /></span>',
    },
    'a-button': {
        props: ['disabled', 'type'],
        emits: ['click'],
        template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
    },
    'a-switch': {
        props: ['checked'],
        emits: ['change'],
        template: '<button class="switch-stub" @click="$emit(\'change\', !checked)"></button>',
    },
    'a-input-number': {
        props: ['value', 'disabled'],
        emits: ['change', 'blur', 'pressEnter'],
        template: '<input :disabled="disabled" :value="value" />',
    },
    'a-input': {
        props: ['value'],
        template: '<input :value="value" />',
    },
    'a-radio-group': {
        template: '<div><slot /></div>',
    },
    'a-radio': {
        template: '<label><slot /></label>',
    },
};

describe('demo UI placement', () => {
    beforeEach(() => {
        localStorage.clear();
        mocks.useFlow.mockReturnValue({ init: vi.fn() });
        mocks.useQcComments.mockReturnValue({
            isQcMode: false,
            clipId: '',
            comments: [],
            hasComments: false,
            submitComment: vi.fn(),
            refresh: vi.fn(),
        });
        mocks.useUI.mockReturnValue({
            canEdit: () => true,
            canOperate: () => true,
            canAnnotate: () => true,
            isCheck: () => false,
            isQcMode: () => false,
            isPlay: () => false,
            has: () => true,
        });
    });

    it('keeps keyframe and stack controls out of the top header', () => {
        mocks.useHeader.mockReturnValue({
            $$: t,
            iState: { fullScreen: false, stackMode: false },
            blocking: false,
            dataIndex: 1,
            onIndexChange: vi.fn(),
            onHelp: vi.fn(),
            onIndexBlur: vi.fn(),
            onUndo: vi.fn(),
            onRedo: vi.fn(),
            onPre: vi.fn(),
            onNext: vi.fn(),
            onPrevClip: vi.fn(),
            onNextClip: vi.fn(),
            onClose: vi.fn(),
            onToggleStack: vi.fn(),
            onToggleKeyframe: vi.fn(),
            onSubmit: vi.fn(),
            canUndo: false,
            canRedo: false,
            saveStatus: '已保存',
            saveStatusTone: 'success',
            qualitySummary: '质检正常',
            isKeyframe: false,
            frameSortNo: 1,
            frameTotal: 1,
            nonKeyframeTip: '',
            demoClipVisible: false,
            clipIndex: 0,
            clipTotal: 1,
            clipName: '',
            taskName: '',
            onFullScreen: vi.fn(),
        });

        const wrapper = mount(Header, {
            global: {
                provide: {
                    [bsContext]: createEditorStub(),
                },
                stubs: {
                    ClipNavigator: true,
                    FrameNavigator: true,
                    HeaderPerformance: true,
                    HeaderStatusPill: true,
                    QcCommentButton: true,
                    QcCommentModal: true,
                    QcCommentHistory: true,
                },
            },
        });

        expect(wrapper.find('.pc-flow__keyframe').exists()).toBe(false);
        expect(wrapper.find('button[title="单帧"]').exists()).toBe(false);
    });

    it('places keyframe and stack controls after interpolation in the timeline toolbar', () => {
        const wrapper = mount(TimeLineToolbar, {
            props: {
                state: createToolbarState() as any,
            },
            global: {
                provide: {
                    [bsContext]: createEditorStub(),
                },
                stubs: {
                    ...antStubs,
                },
            },
        });

        const text = wrapper.find('.bar-center').text();

        expect(text).toContain('插值');
        expect(text).toContain('关键帧');
        expect(text).toContain('叠帧');
        expect(text.indexOf('插值')).toBeLessThan(text.indexOf('关键帧'));
        expect(text.indexOf('关键帧')).toBeLessThan(text.indexOf('叠帧'));
    });

    it('makes selected keyframe and stack states obvious in the toolbar', () => {
        localStorage.setItem('car-demo-stack-mode', '1');

        const wrapper = mount(TimeLineToolbar, {
            props: {
                state: createToolbarState() as any,
            },
            global: {
                provide: {
                    [bsContext]: createEditorStub({ isKeyframe: true }),
                },
                stubs: {
                    ...antStubs,
                },
            },
        });

        const actions = wrapper.findAll('.timeline-action');

        expect(actions).toHaveLength(2);
        actions.forEach((action) => {
            expect(action.classes()).toContain('timeline-action--active');
            expect(action.attributes('aria-pressed')).toBe('true');
            expect(action.find('.timeline-action__indicator').exists()).toBe(true);
            expect(action.find('.timeline-action__indicator--active').exists()).toBe(true);
        });
    });

    it('shows stack as usable and keyframe as read-only in qc mode', () => {
        mocks.useUI.mockReturnValue({
            canEdit: () => false,
            canOperate: () => true,
            canAnnotate: () => true,
            isCheck: () => false,
            isQcMode: () => true,
            isPlay: () => false,
            has: () => true,
        });

        const wrapper = mount(TimeLineToolbar, {
            props: {
                state: createToolbarState() as any,
            },
            global: {
                provide: {
                    [bsContext]: createEditorStub({ isKeyframe: true, modeName: 'qc' }),
                },
                stubs: {
                    ...antStubs,
                },
            },
        });

        const actions = wrapper.findAll('.timeline-action');

        expect(actions).toHaveLength(2);
        expect(actions[0].attributes('aria-pressed')).toBe('true');
        expect(actions[0].attributes('disabled')).toBeDefined();
        expect(actions[1].attributes('disabled')).toBeUndefined();
    });

    it('hides the object instance section in object attributes', () => {
        mocks.useEditClass.mockReturnValue({
            state: {
                objectId: 'object-1',
                trackName: '',
                isBatch: false,
                isInvisible: false,
                trackVisible: true,
                modelClass: 'Car',
                sourceLabel: '人工',
                annotator: 'Alice',
                createdAt: '2026-08-10',
                attrs: [],
                resultInstances: [
                    {
                        id: 'cloud-1',
                        info: '点云对象',
                        name: 'object-1',
                    },
                ],
                occlusion: 'no',
                confidenceLevel: 'high',
                classType: 'car',
                showMsgType: '',
            },
            update: vi.fn(),
            control: { close: vi.fn() },
            onAttChange: vi.fn(),
            onFixedAttrChange: vi.fn(),
            onClassChange: vi.fn(),
            onInstanceRemove: vi.fn(),
            onToggleObjectsVisible: vi.fn(),
            onRemoveObjects: vi.fn(),
            onObjectInstanceRemove: vi.fn(),
            copyAttrFrom: vi.fn(),
            onToggleTrackVisible: vi.fn(),
        });

        const wrapper = mount(EditClassPanel, {
            props: {
                showClose: false,
            },
            global: {
                provide: {
                    [bsContext]: createEditorStub(),
                },
                stubs: {
                    ...antStubs,
                    ObjectClass: {
                        template: '<div class="object-class-stub">标签选择</div>',
                    },
                    QcCommentButton: true,
                    QcCommentModal: true,
                },
            },
        });

        const sections = wrapper.findAll('.edit-section');

        expect(wrapper.find('.object-section').exists()).toBe(false);
        expect(wrapper.find('.object-class-stub').exists()).toBe(false);
    });

    it('disables object creation tools until a label is selected', () => {
        const createToolActions = [
            'createRect',
            'create2DBox',
            'create3DStandardBox',
            'create3DAIBox',
        ];
        const removedToolActions = [
            'create3DCylinder',
            'create3DCone',
            'create3DPrism',
            'model',
        ];
        const createTools = allItems.filter((item) => createToolActions.includes(item.action));
        const noLabelEditor = createEditorStub({ currentClass: '' }) as any;
        const labelEditor = createEditorStub({ currentClass: 'car' }) as any;

        expect(createTools.map((item) => item.action)).toEqual(createToolActions);
        expect(allItems.some((item) => item.action === 'create3DAIBox')).toBe(true);
        expect(allItems.map((item) => item.action)).not.toEqual(expect.arrayContaining(removedToolActions));
        createTools.forEach((tool) => {
            expect(tool.isDisabled?.(noLabelEditor)).toBe(true);
            expect(tool.isDisabled?.(labelEditor)).toBe(false);
        });
    });

    it('removes frame copy from the left tool rail', () => {
        expect(allItems.some((item) => item.action === 'copyFrame')).toBe(false);
    });
});
