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
                v-for="(tag, index) in tags"
                :key="tag.id"
                type="button"
                class="arp-result arp-global-result"
                :class="{ 'arp-result--selected': selectedTag === tag.id }"
                @click="selectTag(tag.id)"
            >
                <span class="arp-result-index">{{ index + 1 }}</span>
                <span>{{ $$(tag.title) }}</span>
            </button>
        </div>
        <Teleport v-if="selectedTag" to=".main-view">
            <GlobalLabelProperties
                :name="$$(selectedTag)"
                :fields="selectedFields"
                :values="values"
                @close="selectedTag = ''"
                @radio-change="handleRadioChange"
                @lane-change="handleLaneCountChange"
            />
        </Teleport>
    </section>
</template>

<script setup lang="ts">
    import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue';
    import { Event as EditorEvent } from 'pc-editor';
    import { CaretDownOutlined, CaretRightOutlined } from '@ant-design/icons-vue';
    import type { RadioChangeEvent } from 'ant-design-vue';
    import { useInjectEditor } from '../../state';
    import useUI from '../../hook/useUI';
    import * as locale from '../Instance/lang';
    import GlobalLabelProperties from './GlobalLabelProperties.vue';

    import type { GlobalField, GlobalFieldKey } from './globalLabelTypes';

    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
    const { canEdit } = useUI();
    const expanded = ref(false);
    const selectedTag = ref<'' | 'environment' | 'road'>('');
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
    const tags: { id: 'environment' | 'road'; title: 'environment' | 'road' }[] = [
        { id: 'environment', title: 'environment' },
        { id: 'road', title: 'road' },
    ];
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
        editor.state.config.showClassView = false;
        selectedTag.value = id;
    }

    /** 重新选择画布或列表对象时让原对象属性接管显示。 */
    function closeForObject() {
        selectedTag.value = '';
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

<style scoped lang="less">
    .arp-global-group {
        flex: 0 0 auto;
        padding: 10px 12px 12px;
        border-top: 1px solid var(--pc-card-border, #20314a);
        background: var(--pc-card-background, #0b1220);
    }
    .arp-global-group--expanded {
        box-sizing: border-box;
        display: flex;
        min-height: 0;
        max-height: 50%;
        flex: 0 1 auto;
        flex-direction: column;
    }
    .arp-global-header {
        display: flex;
        width: 100%;
        height: 30px;
        flex: 0 0 30px;
        align-items: center;
        gap: 7px;
        padding: 0;
        border: 0;
        background: transparent;
        color: #dce6f5;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
        text-align: left;
    }
    .arp-global-header:hover {
        color: #e6fffb;
    }
    .arp-global-title {
        flex: 1;
    }
    .arp-global-items {
        min-height: 0;
        flex: 0 1 auto;
        padding: 6px 0 0;
        overflow-y: auto;
    }
    .arp-global-result {
        margin-top: 0;
        margin-bottom: 0;
    }
    .arp-global-result + .arp-global-result {
        margin-top: 6px;
    }
    .arp-group-dot {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        margin-right: 7px;
        border-radius: 50%;
        background: #1677ff;
    }
    .arp-result {
        display: flex;
        width: 100%;
        height: 36px;
        align-items: center;
        gap: 8px;
        padding: 0 9px;
        border: 1px solid #1d2f49;
        border-radius: 3px;
        background: #111c2d;
        color: #b7c4d7;
        cursor: pointer;
        text-align: left;
        font-size: 13px;
    }
    .arp-result--selected {
        border-color: #1668dc;
        background: #102340;
        color: #e6f4ff;
    }
    .arp-result-index {
        display: grid;
        width: 18px;
        height: 18px;
        flex: 0 0 18px;
        place-items: center;
        border-radius: 50%;
        background: #293d58;
        font-size: 11px;
    }
</style>
