<template>
    <section class="arp-global-group" :class="{ 'arp-global-group--expanded': expanded }">
        <button
            type="button"
            class="arp-global-header"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
        >
            <span class="arp-group-dot" />
            <span class="arp-global-title">{{ $$('global-tags') }}</span>
            <CaretDownOutlined v-if="expanded" />
            <CaretRightOutlined v-else />
        </button>
        <div v-if="expanded" class="arp-global-items">
            <button
                v-for="tag in tags"
                :key="tag.id"
                type="button"
                class="arp-result arp-global-result"
                :class="{ 'arp-result--selected': selectedTag === tag.id }"
                @click="selectTag(tag.id)"
            >
                <AnnotationObjectToolIcon global-tag :color="tag.color" />
                <span class="arp-result-name font-sm">{{ $$(tag.id) }}</span>
            </button>
        </div>
        <Teleport v-if="selectedTag" :to="propertyPanel?.host.value || '.main-view'">
            <GlobalLabelProperties
                v-show="!propertyPanel || propertyPanel.host.value"
                :docked="Boolean(propertyPanel)"
                :name="$$(selectedTag)"
                :fields="selectedFields"
                :values="values"
                @close="closeProperties"
                @radio-change="handleRadioChange"
                @lane-change="handleLaneCountChange"
                ><template v-if="propertyPanel" #header-actions
                    ><PanelModeButton
                        :mode="propertyPanel.mode.value"
                        :title="propertyText('object-properties-title')"
                        @change="propertyPanel.setMode" /></template
            ></GlobalLabelProperties>
        </Teleport>
    </section>
</template>

<script setup lang="ts">
    import AnnotationObjectToolIcon from '../../../../src/views/image-annotation-workbench/components/AnnotationObjectToolIcon.vue';
    import { getImageAnnotationLabelColor } from '../../../../src/views/image-annotation-workbench/labelColors';
    import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue';
    import { Event as EditorEvent } from 'pc-editor';
    import { CaretDownOutlined, CaretRightOutlined } from '@ant-design/icons-vue';
    import type { RadioChangeEvent } from 'ant-design-vue';
    import { useInjectEditor } from '../../state';
    import useUI from '../../hook/useUI';
    import * as locale from '../Instance/lang';
    import GlobalLabelProperties from './GlobalLabelProperties.vue';
    import PanelModeButton from './PanelModeButton.vue';
    import { usePropertyPanel } from './propertyPanelContext';
    import * as propertyLocale from '../EditClass/lang';

    import type { GlobalField, GlobalFieldKey } from './globalLabelTypes';

    const editor = useInjectEditor();
    const propertyPanel = usePropertyPanel();
    const propertyText = editor.bindLocale(propertyLocale);
    const $$ = editor.bindLocale(locale);
    const { canEdit } = useUI();
    const expanded = ref(false);
    const selectedTag = ref<'' | 'environment' | 'road'>('');
    // Switching samples or returning to ordinary objects also releases the global attribute target.
    watch(selectedTag, (tag) => {
        if (propertyPanel) propertyPanel.globalSelected.value = Boolean(tag);
    });
    const defaults: Record<GlobalFieldKey, string> = {
        weather: '晴天',
        timeOfDay: '白天',
        lighting: '强光',
        roadCondition: '干燥',
        roadType: '高速',
        trafficFlow: '稀疏',
        sceneComplexity: '简单',
        laneCount: '',
        intersectionType: '十字',
    };
    const values = reactive({ ...defaults });
    // 配色取标签的业务名称，切换界面语言时仍保留同一颜色。
    const tags = (['environment', 'road'] as const).map((id) => ({
        id,
        color: getImageAnnotationLabelColor(locale.zh[id]),
    }));
    const environmentFields = computed<GlobalField[]>(() => [
        { key: 'weather', title: 'weather', options: options('weather-options') },
        { key: 'timeOfDay', title: 'time-of-day', options: options('time-of-day-options') },
        { key: 'lighting', title: 'lighting', options: options('lighting-options') },
        {
            key: 'roadCondition',
            title: 'road-condition',
            options: options('road-condition-options'),
        },
    ]);
    const roadFields = computed<GlobalField[]>(() => [
        { key: 'roadType', title: 'road-type', options: options('road-type-options') },
        {
            key: 'trafficFlow',
            title: 'traffic-flow',
            options: options('traffic-flow-options'),
        },
        {
            key: 'sceneComplexity',
            title: 'scene-complexity',
            options: options('scene-complexity-options'),
        },
        { key: 'laneCount', title: 'lane-count' },
        {
            key: 'intersectionType',
            title: 'intersection-type',
            options: options('intersection-type-options'),
        },
    ]);
    const selectedFields = computed(() =>
        selectedTag.value === 'environment' ? environmentFields.value : roadFields.value,
    );
    const frameKey = computed(() => editor.state.frames.map((frame) => frame.id).join('|'));
    let loadVersion = 0;

    // 切换样本时从同一帧级标注快照读取全局属性，拒绝较慢的旧样本响应。
    watch(
        frameKey,
        async () => {
            selectedTag.value = '';
            const version = ++loadVersion;
            const frames = editor.state.frames;
            if (!frames.length) return;
            const classificationMap = await editor.businessManager.getFrameClassification(frames);
            if (version !== loadVersion) return;
            const saved = classificationMap[frames[0].id] || {};
            Object.keys(values).forEach((key) => {
                const fieldKey = key as GlobalFieldKey;
                values[fieldKey] =
                    saved[fieldKey] === undefined ? defaults[fieldKey] : String(saved[fieldKey]);
            });
        },
        { immediate: true },
    );

    onMounted(() => editor.addEventListener(EditorEvent.ANNOTATE_SELECT, closeForObject));
    onBeforeUnmount(() => editor.removeEventListener(EditorEvent.ANNOTATE_SELECT, closeForObject));

    /** 点击全局条目替换普通对象浮层，不改变画布对象选择。 */
    function selectTag(id: 'environment' | 'road') {
        selectedTag.value = id;
        if (propertyPanel) {
            propertyPanel.globalSelected.value = true;
            propertyPanel.open();
        } else editor.state.config.showClassView = false;
    }

    /** 重新选择画布或列表对象时让原对象属性接管显示。 */
    function closeForObject() {
        selectedTag.value = '';
        if (propertyPanel) propertyPanel.globalSelected.value = false;
    }

    /** 关闭仅隐藏窗口，保留全局标签选择及字段草稿。 */
    function closeProperties(): void {
        if (propertyPanel) propertyPanel.close();
        else selectedTag.value = '';
    }

    /** 显示文案随语言切换，存储枚举沿用2D值以免切换语言丢失选中。 */
    function options(key: keyof typeof locale.en) {
        const labels = $$(key).split(',');
        return locale.zh[key].split(',').map((value, index) => ({ value, label: labels[index] }));
    }

    /** 更新单选字段并沿用设计器样本级帧分类保存链路。 */
    function handleRadioChange(key: GlobalFieldKey, event: RadioChangeEvent) {
        if (!canEdit()) return;
        values[key] = String(event.target.value);
        persistValues();
    }

    /** 车道数允许留空，仅接受正整数，匹配图像工作台字段限制。 */
    function handleLaneCountChange(event: Event) {
        if (!canEdit()) return;
        const input = event.target as HTMLInputElement;
        const value = input.value;
        if (!value) values.laneCount = '';
        else if (Number.isSafeInteger(Number(value)) && Number(value) > 0) values.laneCount = value;
        else input.value = values.laneCount;
        persistValues();
    }

    /** 全局字段在当前样本的全部帧共享，并标记帧待保存。 */
    function persistValues() {
        const frames = editor.state.frames;
        if (canEdit() && frames.length)
            editor.businessManager.setFrameClassification(frames, { ...values });
    }
</script>
