import { reactive, ref, onMounted, onBeforeUnmount, computed } from 'vue';
import * as _ from 'lodash';
import * as THREE from 'three';
import { AnnotateObject, Rect } from 'pc-render';
import {
    IUserData,
    Event as EditorEvent,
    IClassType,
    AttrType,
    StatusType,
    IFrame,
} from 'pc-editor';
import type { IClass, IState, IItem } from './type';
import { useInjectEditor } from '../../state';
import * as locale from './lang';

import useItem from './useItem';
import useClassItem from './useClassItem';
import useTrackItem from './useTrackItem';

export const animation = {
    onEnter(node: any, done: any) {},
    onLeave(node: any, done: any) {
        done();
    },
};

const noClassifyKey = '__NO__Classify__' + Date.now();
const noClassKey = '__NO__Class__' + Date.now();

export default function useInstance() {
    let editor = useInjectEditor();
    const pc = editor.pc;
    const editorState = editor.state;
    let itemHandler = useItem();
    let trackHandler = useTrackItem();
    let classHandler = useClassItem();
    let domRef = ref<HTMLDivElement | null>(null);

    let attrObjectMap: Record<string, AnnotateObject> = {};

    let $$ = editor.bindLocale(locale);

    let updateListFlag = true;
    let updateAttrFlag = true;
    let updateSelectFlag = true;

    const state = reactive<IState>({
        trackId: '',
        classType: '',
        selectMap: {},
        list: [],
        activeClass: [],
        labelFilter: '',
        objectN: 0,
        showAttr: false,
        globalClassMap: {},
        globalTrackMap: {},
        expandAll: false,
    });

    // @ts-ignore
    window.testState = state;

    // 只展示存在对象的标签；对象名称和标签名均参与查询。
    const filteredList = computed(() => {
        const q = (state.labelFilter || '').trim().toLowerCase();
        return state.list.flatMap((item) => {
            if (!item.data.length) return [];
            if (!q) return [item];
            const groupMatches = [item.className, item.classType, item.classId].some((value) =>
                (value || '').toLowerCase().includes(q),
            );
            const data = groupMatches
                ? item.data
                : item.data.filter((track) =>
                      [track.name, item.className + track.name].some((name) =>
                          (name || '').toLowerCase().includes(q),
                      ),
                  );
            return data.length ? [{ ...item, data }] : [];
        });
    });

    // *****life hook******
    onMounted(() => {
        editor.addEventListener(EditorEvent.RESULT_EXPAND_TOGGLE, onExpandToggle);
        editor.addEventListener(EditorEvent.ANNOTATE_SELECT, onSelect);
        editor.addEventListener(EditorEvent.ANNOTATE_REMOVE, onUpdateList);
        editor.addEventListener(EditorEvent.ANNOTATE_ADD, onUpdateList);
        editor.addEventListener(EditorEvent.ANNOTATE_CHANGE, onAnnotateChange);
        editor.addEventListener(EditorEvent.ANNOTATE_LOAD, onUpdateList);
        // Always build flat label list (even with zero objects) so ~79 tags are browsable
        updateListFlag = true;
        update();
    });

    onBeforeUnmount(() => {
        editor.removeEventListener(EditorEvent.RESULT_EXPAND_TOGGLE, onExpandToggle);
        editor.removeEventListener(EditorEvent.ANNOTATE_SELECT, onSelect);
        editor.removeEventListener(EditorEvent.ANNOTATE_REMOVE, onUpdateList);
        editor.removeEventListener(EditorEvent.ANNOTATE_ADD, onUpdateList);
        editor.removeEventListener(EditorEvent.ANNOTATE_CHANGE, onAnnotateChange);
        editor.removeEventListener(EditorEvent.ANNOTATE_LOAD, onUpdateList);
    });

    // *****life hook******

    let scrollSelectToView = _.debounce(() => {
        if (!domRef.value) return;
        let items = domRef.value.querySelectorAll('.pc-result-row--selected');

        if (items.length > 0) {
            let dom = items[0];
            if (!isSelectVisible(dom as any, domRef.value)) {
                dom.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
            }
        }
    }, 100);

    function isSelectVisible(dom: HTMLDivElement, parent: HTMLDivElement) {
        let parentBox = parent.getBoundingClientRect();
        let domBox = dom.getBoundingClientRect();

        if (domBox.y + domBox.height > parentBox.y + parentBox.height || domBox.y < parentBox.y)
            return false;
        return true;
    }

    let classValueLabel = computed(() => {
        let valueLabelMap: Record<string, string> = {};
        editorState.classTypes.forEach((config) => {
            config.attrs.forEach((attr) => {
                let valuePre = `${config.name}-${attr.name}`;
                let valueKey = '';
                if (attr.type === AttrType.TEXT) {
                    return;
                } else {
                    attr.options.forEach((item) => {
                        valueKey = `${valuePre}-${item.value}`;
                        valueLabelMap[valueKey] = item.label;
                    });
                }
            });
        });
        return valueLabelMap;
    });

    let update = _.debounce((needUpdateSelect = true) => {
        if (editor.state.status === StatusType.Play) return;

        console.log('result list update');

        if (updateListFlag) {
            updateAttrFlag = true;
            updateSelectFlag = true;
            updateList();
        }

        if (updateSelectFlag && needUpdateSelect) {
            updateSelect();
        }

        scrollSelectToView();
    }, 100);

    function onUpdateList() {
        updateListFlag = true;
        update();
    }

    function onExpandToggle() {
        let { config } = editor.state;
        let expandAll = !state.expandAll;
        state.expandAll = expandAll;

        state.activeClass = expandAll ? state.list.map((e) => e.key) : [];
        state.list.forEach((classInfo) => {
            classInfo.data.forEach((trackInfo) => {
                trackInfo.active = expandAll ? [trackInfo.key] : [];
            });
        });

        config.showAttr = expandAll;
    }

    function onAnnotateChange(data: any) {
        let objects = data.data.objects as AnnotateObject[];
        let type = data.data.type as string;
        let datas = data.data.datas ?? {};
        let curFrame = editor.getCurrentFrame();
        const _data = Array.isArray(datas) ? datas[0] : datas;
        if (type === 'userData') {
            // 名称编辑也要重建展示数据和搜索结果，不能只更新旧属性摘要。
            if ('trackId' in _data || 'classType' in _data || 'trackName' in _data) {
                updateListFlag = true;
            }
        }
        if (type === 'visible') {
            updateListFlag = true;
        }

        objects.forEach((e) => {
            let frame = (e as any).frame as IFrame;
            let trackId = e.userData.trackId;
            if (frame.id === curFrame.id && trackId) {
                attrObjectMap[trackId] = e;
                updateAttrFlag = true;
            }
        });

        update();
    }

    function updateList() {
        let object3Ds = pc.getAnnotate3D();
        let object2Ds = pc.getAnnotate2D();
        let objects = [...object3Ds, ...object2Ds];

        let trackMap: Record<string, IItem> = {};
        let classMap: Record<string, IClass> = {};

        let oldActive = getOldActive();
        const prevActiveClass = [...state.activeClass];

        // Preserve group appearance order from classTypes so same-category labels stay adjacent
        const groupOrderMap = new Map<string, number>();
        editor.state.classTypes.forEach((item) => {
            const gk = item.group || noClassifyKey;
            if (!groupOrderMap.has(gk)) groupOrderMap.set(gk, groupOrderMap.size);
        });
        if (!groupOrderMap.has(noClassifyKey)) {
            groupOrderMap.set(noClassifyKey, groupOrderMap.size);
        }

        const flatList: IClass[] = [];
        state.list = [];

        const noClassMapKey = noClassKey;
        let noClass: IClass = {
            key: noClassMapKey,
            classId: '',
            classType: '',
            className: $$('class-required'),
            groupOrder: groupOrderMap.get(noClassifyKey) ?? 9999,
            classOrder: editor.state.classTypes.length,
            groupName: $$('no-project'),
            data: [],
            visible: true,
            color: '',
            isModel: false,
        };
        classMap[noClassMapKey] = noClass;

        editor.state.classTypes.forEach((item, classOrder) => {
            const groupKey = item.group || noClassifyKey;
            const groupName = item.groupLabel || item.group || $$('no-project');
            let classMapId = item.id + item.name;
            let insList: IClass = {
                key: classMapId,
                classId: item.id,
                classType: item.id,
                className: item.label || item.name,
                groupOrder: groupOrderMap.get(groupKey) ?? 9999,
                classOrder,
                groupName,
                color: item.color,
                data: [],
                visible: false,
                isModel: false,
            };
            flatList.push(insList);
            classMap[classMapId] = insList;
        });

        objects.forEach((obj) => {
            let uuid = obj.uuid;
            let userData = obj.userData as Required<IUserData>;

            let trackId = userData.trackId;
            let trackName = userData.trackName;
            let { className, classType, classId, isModel } = getClassInfo(userData);
            let classConfig = editor.getClassType(classId || classType);
            if (classConfig && classConfig.label) className = classConfig.label;

            if (!attrObjectMap[trackId]) attrObjectMap[trackId] = obj;

            const resolvedClassId = classConfig?.id || classId;
            const resolvedClassType = classConfig?.name || classType;
            const groupKey = classConfig?.group || noClassifyKey;
            const groupName = classConfig?.groupLabel || $$('no-project');
            let trackMapId = trackId;
            // Prefer config-based key when available; fall back for unlabeled / model
            let classMapId = classConfig
                ? classConfig.id + classConfig.name
                : resolvedClassId
                  ? resolvedClassId + resolvedClassType
                  : noClassMapKey;

            let name = userData.id.slice(-4);

            let item: IItem = {
                id: uuid,
                key: '',
                isTrackItem: false,
                data: [],
                annotateType:
                    obj instanceof THREE.Object3D ? '3d' : obj instanceof Rect ? 'rect' : 'box2d',
                name: name,
                visible: obj.visible,
                isModel: !!userData.modelClass,
                active: [],
            };

            if (!classMap[classMapId]) {
                let color = classConfig ? classConfig.color : '#ffffff';
                let insList: IClass = {
                    key: classMapId,
                    classId: resolvedClassId,
                    classType: resolvedClassType,
                    className: className || $$('class-required'),
                    groupOrder: groupOrderMap.get(groupKey) ?? groupOrderMap.size,
                    classOrder: editor.state.classTypes.length,
                    groupName,
                    color,
                    data: [],
                    visible: false,
                    isModel: isModel,
                };
                flatList.push(insList);
                classMap[classMapId] = insList;
            }

            if (!trackMap[trackMapId]) {
                let trackItem: IItem = {
                    id: trackId,
                    key: trackMapId,
                    name: trackName,
                    isTrackItem: true,
                    annotateType: '',
                    visible: false,
                    // 已匹配平台标签的模型结果仍保留AI来源，不能按标签归类误标为人工。
                    isModel: !!userData.modelClass,
                    data: [],
                    attrLabel: '',
                    active: oldActive[trackMapId] || [],
                };

                classMap[classMapId].data.push(trackItem);
                trackMap[trackMapId] = trackItem;
            }

            trackMap[trackMapId].data.push(item);
        });

        // Preserve the catalog order inside each group.
        flatList.sort((a, b) => {
            if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
            return a.classOrder - b.classOrder;
        });

        // Keep unlabeled bucket only when it has objects; place at end
        if (noClass.data.length > 0) {
            flatList.push(noClass);
        }

        filterInfo(flatList);
        state.list = flatList;
        state.objectN = flatList.reduce((n, c) => n + c.data.length, 0);

        // Restore expanded labels; auto-expand labels that have objects if previously empty
        const nextActive = new Set(prevActiveClass.filter((k) => classMap[k]));
        flatList.forEach((c) => {
            if (c.data.length > 0 && prevActiveClass.length === 0) {
                // first paint: expand labels with objects
            }
            if (c.data.length > 0 && prevActiveClass.includes(c.key)) {
                nextActive.add(c.key);
            }
        });
        // On first load / full rebuild with no prior active, expand labels that have objects
        if (prevActiveClass.length === 0) {
            flatList.forEach((c) => {
                if (c.data.length > 0) nextActive.add(c.key);
            });
        }
        state.activeClass = Array.from(nextActive);

        state.globalTrackMap = trackMap;
        state.globalClassMap = classMap;
        updateListFlag = false;
    }

    function updateAttr() {
        if (editorState.config.enableShowAttr && editorState.config.showAttr) {
            for (let trackId in attrObjectMap) {
                let object = attrObjectMap[trackId];

                let { classType, classId } = getClassInfo(object.userData);
                let classConfig = editor.getClassType(classId || classType);
                let trackItem = state.globalTrackMap[trackId];

                if (classConfig && trackItem) {
                    trackItem.attrLabel = getAttrLabel(object.userData.attrs, classConfig);
                }
            }
        }

        updateAttrFlag = false;
        attrObjectMap = {};
    }

    function updateSelect() {
        let selection = editor.pc.selection;
        if (selection.length === 0) {
            state.selectMap = {};
            state.trackId = '';
            return;
        }

        let userData = selection[0].userData;
        let trackId = userData.trackId || '';
        let { className, classType, classId } = getClassInfo(userData);
        let classConfig = editor.getClassType(classId || classType);
        const resolvedClassId = classConfig?.id || classId;
        const resolvedClassType = classConfig?.name || classType;

        let selectMap = {};
        selection.forEach((e) => {
            selectMap[e.uuid] = true;
        });
        state.selectMap = selectMap;
        state.trackId = userData.trackId;
        editor.state.currentClass = resolvedClassId || userData.classId || '';
        let classMapId = classConfig
            ? classConfig.id + classConfig.name
            : resolvedClassId
              ? resolvedClassId + resolvedClassType
              : noClassKey;

        if (state.activeClass.indexOf(classMapId) < 0) {
            state.activeClass = [...state.activeClass, classMapId];
        }
        state.list.forEach((classInfo) => {
            classInfo.data.forEach((trackInfo) => {
                if (trackInfo.key === trackId) {
                    trackInfo.active = [trackId];
                }
            });
        });

        updateSelectFlag = false;
    }

    function getOldActive() {
        let activeMap = {} as Record<string, string[]>;
        state.list.forEach((classInfo) => {
            classInfo.data.forEach((track) => {
                activeMap[track.key] = track.active;
            });
        });
        return activeMap;
    }

    function getAttrLabel(attrs: any = {}, classConfig: IClassType) {
        let index = 0;
        let str = '';
        let valueMap = classValueLabel.value;
        classConfig.attrs.forEach((e) => {
            let value = attrs[e.name];
            if (empty(value)) return;

            let valueKeyPre = `${classConfig.name}-${e.name}`;
            let valueKey = e.type === AttrType.TEXT ? valueKeyPre : `${valueKeyPre}-${value}`;

            let valueLabel = '';

            if (Array.isArray(value)) {
                let label;
                value.forEach((e, index) => {
                    valueKey = `${valueKeyPre}-${e}`;
                    label = valueMap[valueKey] || e;
                    valueLabel += index === 0 ? label : `,${label}`;
                });
            } else {
                valueKey = e.type === AttrType.TEXT ? valueKeyPre : `${valueKeyPre}-${value}`;
                valueLabel = valueMap[valueKey] || value;
            }

            value = Array.isArray(value) ? value.join(',') : value;
            str += index === 0 ? valueLabel : ` | ${valueLabel}`;
            index++;
        });
        return str;
    }

    function empty(value: any) {
        return (
            value === null ||
            value === undefined ||
            value === '' ||
            (Array.isArray(value) && value.length === 0)
        );
    }

    function filterInfo(list: IClass[]) {
        let objectN = 0;
        list.forEach((classInfo) => {
            let classVisible = false;
            classInfo.data.forEach((trackInfo) => {
                let hasVisible = false;
                let haInvisible = false;
                trackInfo.data.forEach((e) => {
                    if (e.visible) {
                        hasVisible = true;
                        classVisible = true;
                    }
                    if (e.invisible) haInvisible = true;
                });
                trackInfo.visible = hasVisible;
                trackInfo.invisible = haInvisible;
                objectN++;
            });
            classInfo.visible = classVisible;
        });
        return objectN;
    }

    function getClassInfo(userData: IUserData) {
        let className = userData.classType || userData.modelClass || '';
        let classType = noClassKey;
        let isModel = false;
        if (userData.classType) {
            classType = userData.classType;
        } else if (userData.modelClass) {
            classType = '__Model__##' + userData.modelClass;
            isModel = true;
        }
        return { className, classType, isModel, classId: userData.classId ?? '' };
    }

    function onItemClick(item: IItem) {
        if (!item.visible) return;

        let objects = item.annotateType === '3d' ? pc.getAnnotate3D() : pc.getAnnotate2D();
        let find = _.find(objects, (box: THREE.Object3D) => {
            return box.uuid === item.id;
        }) as THREE.Object3D;

        if (find) {
            pc.selectObject(find as any);
        }
    }

    function onItemTool(action: string, item: IItem) {
        switch (action) {
            case 'itemClick':
                onItemClick(item);
                break;
            case 'toggleVisible':
                itemHandler.onToggleVisible(item);
                break;
            case 'annotation':
                itemHandler.onAnnotation(item);
                break;
            case 'edit':
                itemHandler.onEdit(item);
                break;
            case 'delete':
                itemHandler.onDelete(item);
                break;
        }
    }

    function onClassTool(
        action: 'toggleVisible' | 'edit' | 'delete' | 'clickHeader',
        item: IClass,
    ) {
        switch (action) {
            case 'toggleVisible':
                classHandler.onToggleVisible(item);
                break;
            case 'edit':
                classHandler.onEdit(item);
                break;
            case 'delete':
                classHandler.onDelete(item);
                break;
            case 'clickHeader':
                classHandler.onHeaderClick(item);
                break;
        }
    }

    function onTrackTool(action: 'toggleVisible' | 'delete' | 'edit' | 'select', item: IItem) {
        switch (action) {
            case 'toggleVisible':
                trackHandler.onToggleVisible(item);
                break;
            case 'delete':
                trackHandler.onDelete(item);
                break;
            case 'edit':
                trackHandler.onEdit(item);
                break;
            case 'select':
                trackHandler.onSelect(item);
                break;
        }
    }

    function onSelect() {
        if (editor.state.status === StatusType.Play) return;

        updateSelectFlag = true;
        update();
    }

    function onToggleAttr() {
        editor.state.config.showAttr = !editor.state.config.showAttr;
        if (editor.state.config.showAttr) {
            updateListFlag = true;
            updateAttrFlag = true;
            update();
        } else {
            scrollSelectToView();
        }
    }

    function onDeleteAll() {
        let trackIdMap = {} as Record<string, boolean>;
        state.list.forEach((e) => {
            e.data.forEach((trackInfo) => {
                trackInfo.data.forEach((obj) => {
                    trackIdMap[obj.id] = true;
                });
            });
        });
        let annotate3D = editor.pc.getAnnotate3D();
        let annotate2D = editor.pc.getAnnotate2D();

        let objects = [...annotate3D, ...annotate2D].filter((e) => trackIdMap[e.uuid]);

        editor
            .showConfirm({
                title: $$('msg-delete-title'),
                subTitle: $$('msg-delete-all', { n: state.objectN }),
                okText: $$('msg-delete-title'),
                okDanger: true,
            })
            .then(
                () => {
                    if (objects.length > 0) {
                        editor.cmdManager.execute('delete-object', objects);
                    }
                },
                () => {},
            );
    }

    return {
        editor,
        noClassKey,
        state,
        filteredList,
        domRef,
        onToggleAttr,
        onDeleteAll,
        onItemTool,
        onClassTool,
        onTrackTool,
        $$,
    };
}
