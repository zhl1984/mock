import { StatusType } from 'pc-editor';
import Editor from '../../common/Editor';
import { BsUIType as UIType } from '../../config/ui';
import { Component } from 'vue';
import SetHelper2D from './setHelper2D.vue';
import SnapAlignMenu from './SnapAlignMenu.vue';
import { ILocale } from './lang/type';
import { GEO_ICON } from './geoIcons';
export interface IItemConfig {
    action: string;
    // label: string;
    title: ($$: (name: keyof ILocale, args?: Record<string, any>) => string) => string;
    getStyle?: (editor: Editor) => any;
    extra?: () => Component;
    menu?: () => Component;
    hasMsg?: (editor: Editor) => boolean;
    getIcon: (editor: Editor) => string;
    isDisplay: (editor: Editor) => boolean;
    isActive: (editor: Editor) => boolean;
    isDisabled?: (editor: Editor) => boolean;
}

function hasNoSelectedLabel(editor: Editor) {
    return !editor.state.currentClass;
}

export const allItems: IItemConfig[] = [
    {
        action: 'createRect',
        // label: 'Rect',
        title: ($$) => $$('title_rect'),
        getIcon: function (editor: Editor) {
            return 'iconfont icon-biaozhunkuang';
        },
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            return (
                state.modeConfig.ui[UIType.create2dRect] &&
                state.config.showSingleImgView &&
                state.config.projectPoint4
            );
        },
        isActive: function (editor: Editor) {
            // return state.config.activeRect;
            return false;
        },
        isDisabled: hasNoSelectedLabel,
    },
    {
        action: 'create2DBox',
        title: ($$) => $$('title_create2DBox'),
        getIcon: function (editor: Editor) {
            return 'iconfont icon-biaozhunkuang';
        },
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            return (
                state.modeConfig.ui[UIType.create2dBox] &&
                state.config.showSingleImgView &&
                state.config.projectPoint8
            );
        },
        isActive: function (editor: Editor) {
            // return state.config.active2DBox;
            return false;
        },
        isDisabled: hasNoSelectedLabel,
    },
    {
        action: 'create3DStandardBox',
        title: ($$) => $$('title_3d_cuboid'),
        getIcon: function () {
            return GEO_ICON.cuboid;
        },
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            // Always show all geometry tools; class default only auto-activates on label select.
            return state.modeConfig.ui[UIType.create3dBox] && !state.config.showSingleImgView;
        },
        isActive: function (editor: Editor) {
            return (
                editor.state.status === StatusType.Create &&
                editor.actionManager.currentAction?.name === 'createObjectWith3' &&
                editor.state.config.boxMethod !== 'AI' &&
                (editor.state.config.geometryMethod || 'cuboid') === 'cuboid'
            );
        },
        isDisabled: hasNoSelectedLabel,
    },
    {
        action: 'create3DAIBox',
        title: ($$) => $$('title_3d_ai'),
        getIcon: function () {
            return 'iconfont icon-a-aikuang';
        },
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            return state.modeConfig.ui[UIType.create3dBox] && !state.config.showSingleImgView;
        },
        isActive: function (editor: Editor) {
            return (
                editor.state.status === StatusType.Create &&
                editor.actionManager.currentAction?.name === 'createObjectWith3' &&
                editor.state.config.boxMethod === 'AI'
            );
        },
        isDisabled: hasNoSelectedLabel,
    },
    {
        action: 'translate',
        title: ($$) => $$('title_translate'),
        getIcon: function (editor: Editor) {
            return 'iconfont icon-yidong';
        },
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            return state.modeConfig.ui[UIType.translate] && !state.config.showSingleImgView;
        },
        isActive: function (editor: Editor) {
            let state = editor.state;
            return state.config.activeTranslate;
        },
    },
    {
        action: 'snapAlign',
        title: ($$) => $$('snap_align_title'),
        getIcon: function () {
            return 'iconfont icon-xianshi';
        },
        menu: () => SnapAlignMenu,
        isDisplay: function () {
            return false;
        },
        isActive: function () {
            return false;
        },
    },
    // {
    //     action: 'projection',
    //     title: () => 'Projection',
    //     getIcon: function (editor: Editor) {
    //         return 'iconfont icon-yingshe';
    //     },
    //     isDisplay: function (editor: Editor) {
    //         let state = editor.state;
    //         return state.modeConfig.ui[UIType.project] && state.imgViews.length > 0;
    //     },
    //     isActive: function (editor: Editor) {
    //         return false;
    //     },
    // },
    {
        action: 'reProjection',
        title: () => 'Re-Projection',
        getIcon: function (editor: Editor) {
            return 'iconfont icon-xuanzhuan';
        },
        isDisplay: function () {
            return false;
        },
        isActive: function (editor: Editor) {
            return false;
        },
    },
    {
        action: 'track',
        title: ($$) => $$('title_track'),
        getIcon: function (editor: Editor) {
            return 'iconfont icon-fuzhuxian';
        },
        extra: () => SetHelper2D,
        isDisplay: function (editor: Editor) {
            let state = editor.state;
            return state.modeConfig.ui[UIType.track] && state.config.showSingleImgView;
        },
        isActive: function (editor: Editor) {
            let state = editor.state;
            return state.config.activeTrack;
        },
    },
    // {
    //     action: 'filter2D',
    //     // label: 'filter2D',
    //     title: ($$) => $$('title_filter2D'),
    //     getIcon: function (editor: Editor) {
    //         return 'iconfont icon-shaixuan';
    //     },
    //     isDisplay: function (editor: Editor) {
    //         let state = editor.state;
    //         return state.modeConfig.ui[UIType.filter2D];
    //     },
    //     isActive: function (editor: Editor) {
    //         let state = editor.state;
    //         return state.config.filter2DByTrack;
    //     },
    // },
];
