import { useInjectEditor } from '../../state';
import { IItem } from './type';
import { AnnotateObject } from 'pc-render';
import { Event as EditorEvent } from 'pc-editor';
import * as _ from 'lodash';
import * as locale from './lang';

export default function useTrackItem() {
    let editor = useInjectEditor();
    let pc = editor.pc;
    let $$ = editor.bindLocale(locale);

    /** 同一对象重复编辑收起属性且保留选择；其他对象则切换选择并打开属性。 */
    function onEdit(item: IItem) {
        const isSelected = pc.selection.some((object) => object.userData.trackId === item.id);
        if (editor.state.config.showClassView && isSelected) {
            editor.state.config.showClassView = false;
            return;
        }
        onSelect(item);
        editor.viewManager.showClassView(item.id);
    }

    function onSelect(item: IItem) {
        let annotate3D = pc.getAnnotate3D();
        let annotate2D = pc.getAnnotate2D();

        let objects = [...annotate3D, ...annotate2D].filter((e) => e.userData.trackId === item.id);
        editor.pc.selectObject(objects);
    }

    /** 对象列表只删除本帧同一对象的绘制结果，全帧删除由时间轴确认执行。 */
    function onDelete(item: IItem) {
        const objects = [...pc.getAnnotate3D(), ...pc.getAnnotate2D()].filter(
            (object) => object.userData.trackId === item.id,
        );
        if (objects.length) editor.cmdManager.execute('delete-object', objects);
    }

    function onToggleVisible(item: IItem) {
        let visible = !item.visible;
        item.visible = visible;

        let idMap = {} as Record<string, boolean>;
        item.data.forEach((e) => {
            idMap[e.id] = true;
        });

        let annotate3D = pc.getAnnotate3D();
        let annotate2D = pc.getAnnotate2D();
        let objects = [...annotate3D, ...annotate2D].filter((object) => idMap[object.uuid]);

        if (objects.length > 0) {
            editor.cmdManager.execute('toggle-visible', { objects, visible: visible });
        }
    }

    return {
        onEdit,
        onSelect,
        onDelete,
        onToggleVisible,
    };
}
