<script setup lang="ts">
    import {
        computed,
        nextTick,
        ref,
        reactive,
        watch,
        onMounted,
        onBeforeUnmount,
        provide,
        type ComponentPublicInstance,
    } from 'vue';
    import {
        ScanOutlined,
        MessageOutlined,
        ProfileOutlined,
        WarningOutlined,
    } from '@ant-design/icons-vue';
    import { useInjectEditor } from '../../state';
    import Instance from '../Instance/index.vue';
    import QcComments from './QcComments.vue';
    import EditClass from '../EditClass/index.vue';
    import useQcComments from '../Qc/useQcComments';
    import { useProvideControl } from '../EditClass/useControl';
    import PanelModeButton from './PanelModeButton.vue';
    import AnnotationPanelDock from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelDock.vue';
    import AnnotationPanelHeader from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelHeader.vue';
    import AnnotationPanelSearch from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelSearch.vue';
    import AnnotationPanelValidation from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelValidation.vue';
    import AnnotationPanelDivider from '../../../../src/views/image-annotation-workbench/components/AnnotationPanelDivider.vue';
    import AnnotationFunctionPanel from '../../../../src/views/image-annotation-workbench/components/AnnotationFunctionPanel.vue';
    import {
        useFunctionPanels,
        type FunctionPanelTab,
    } from '../../../../src/views/image-annotation-workbench/useFunctionPanels';
    import { useDockedPanelHeights } from '../../../../src/views/image-annotation-workbench/useDockedPanelHeights';
    import type { FloatingPanelState } from '../../../../src/views/image-annotation-workbench/useFloatingPanel';
    import * as locale from './panelLocale';
    import { propertyPanelKey } from './propertyPanelContext';
    import { usePointCloudValidation } from './usePointCloudValidation';
    const props = defineProps<{ canvasElement?: HTMLElement }>();
    const emit = defineEmits<{
        (event: 'panel-toggle', open: boolean): void;
        (event: 'resize-start', pointer: PointerEvent): void;
    }>();
    const editor = useInjectEditor();
    const text = editor.bindLocale(locale);
    const { openCommentsRequest } = useQcComments();
    const { panels, railTabs, unfixedActiveTab, dockedOpen, frontTab, open, close, setMode } =
        useFunctionPanels(
            () => true,
            () => true,
        );
    const titles = computed<Record<FunctionPanelTab, string>>(() => ({
        results: text('results'),
        attributes: text('attributes'),
        comments: text('comments'),
        validation: text('validation'),
    }));
    const icons = {
        results: ScanOutlined,
        attributes: ProfileOutlined,
        comments: MessageOutlined,
        validation: WarningOutlined,
    };
    const railOrder: FunctionPanelTab[] = ['results', 'attributes', 'comments', 'validation'];
    const visibleRail = computed(() =>
        railOrder
            .filter((tab) => railTabs.value.includes(tab))
            .map((tab) => ({
                tab,
                title: titles.value[tab],
                icon: icons[tab],
                count: tab === 'validation' ? issues.value.length : undefined,
            })),
    );
    const floating = reactive<Record<FunctionPanelTab, FloatingPanelState>>({
        results: { manualSize: false },
        attributes: { manualSize: false },
        comments: { manualSize: false },
        validation: { manualSize: false },
    });
    const dock = ref<InstanceType<typeof AnnotationPanelDock>>();
    const stack = computed(() => dock.value?.stackElement);
    const globalSelected = ref(false);
    const hosts = reactive<Partial<Record<FunctionPanelTab, HTMLElement>>>({});
    const targets = reactive<Record<FunctionPanelTab, HTMLElement | string>>({
        results: 'body',
        attributes: 'body',
        comments: 'body',
        validation: 'body',
    });
    // Keep persistent portals enabled in Vue 3.2, including while hidden. Delaying only
    // the target update keeps forms mounted while moving them into a new dock/floating host.
    for (const tab of railOrder)
        watch(
            () => hosts[tab],
            async (host) => {
                if (!host) return;
                await nextTick();
                if (hosts[tab] === host) targets[tab] = host;
            },
            { flush: 'post' },
        );
    // Stable template refs prevent Teleport from remounting forms when their panel moves.
    const hostRefs = Object.fromEntries(
        railOrder.map((tab) => [
            tab,
            (node: Element | ComponentPublicInstance | null) => {
                hosts[tab] = node instanceof HTMLElement ? node : undefined;
            },
        ]),
    ) as Record<FunctionPanelTab, (node: Element | ComponentPublicInstance | null) => void>;
    /** Hidden panels retain their business instance and resolve the last visible mode on re-entry. */
    function modeFor(tab: FunctionPanelTab) {
        return panels.value.find((pane) => pane.tab === tab)?.mode ?? 'unfixed';
    }
    provide(propertyPanelKey, {
        globalSelected,
        host: computed(() => hosts.attributes),
        mode: computed(() => modeFor('attributes')),
        open() {
            editor.state.config.showClassView = true;
            open('attributes');
        },
        close() {
            closePane('attributes');
        },
        setMode(mode) {
            setMode('attributes', mode);
        },
    });
    const dockedKeys = computed(() =>
        panels.value
            .filter((pane) => pane.mode !== 'floating')
            .map((pane) => (pane.mode === 'unfixed' ? 'unfixed' : pane.tab)),
    );
    const {
        heights,
        start: resizeHeight,
        handleKeydown,
    } = useDockedPanelHeights(stack, () => dockedKeys.value);
    const descriptors = computed(() =>
        panels.value.map((pane) => ({
            ...pane,
            key: pane.mode === 'unfixed' ? 'unfixed' : pane.tab,
            split:
                pane.mode === 'floating'
                    ? -1
                    : dockedKeys.value.indexOf(pane.mode === 'unfixed' ? 'unfixed' : pane.tab) - 1,
        })),
    );
    const { issues, keyword, filteredIssues, selectIssue, hasSelection } = usePointCloudValidation(
        () => open('attributes'),
    );
    const validationItems = computed(() =>
        filteredIssues.value.map((issue) => ({
            id: issue.id,
            resultId: issue.id,
            name: issue.name,
            message: text('required'),
        })),
    );
    function selectValidationIssue(id: string) {
        const issue = issues.value.find((item) => item.id === id);
        if (issue) void selectIssue(issue);
    }
    watch(dockedOpen, (value) => emit('panel-toggle', value), { immediate: true });
    watch(openCommentsRequest, () => open('comments'));
    // Existing creation/edit commands remain the single source of property-panel visibility.
    watch(
        () => editor.state.config.showClassView,
        (value) => (value ? open('attributes') : close('attributes')),
    );
    useProvideControl({
        needUpdate: () => true,
        close() {
            /* No selection becomes an empty attribute pane, without closing the user's layout. */
        },
        open() {
            editor.state.config.showClassView = true;
            open('attributes');
        },
    });
    /** Closing a pane never clears the selected object or other pinned windows. */
    function closePane(tab: FunctionPanelTab): void {
        close(tab);
        if (tab === 'attributes') editor.state.config.showClassView = false;
    }
    /** The rail can reopen an empty property pane; selection fills the same instance later. */
    function openPane(tab: FunctionPanelTab): void {
        open(tab);
        if (tab === 'attributes') editor.state.config.showClassView = true;
    }
    /** Submission validation uses a DOM event only as an in-document command, not persisted data. */
    function openValidation(): void {
        open('validation');
    }
    onMounted(() => window.addEventListener('pc-open-validation', openValidation));
    onBeforeUnmount(() => window.removeEventListener('pc-open-validation', openValidation));
</script>
<template>
    <AnnotationPanelDock
        ref="dock"
        class="pc-editor-operation"
        :open="dockedOpen"
        dockable
        resizable
        :active-tab="unfixedActiveTab"
        :tabs="visibleRail"
        :label="titles.results"
        :tabs-label="text('panelTabs')"
        @resize-start="emit('resize-start', $event)"
        @select="openPane"
    >
        <template #default>
            <template v-for="pane in descriptors" :key="pane.tab">
                <AnnotationPanelDivider
                    v-if="pane.split >= 0"
                    :label="text('resizeHeight')"
                    @resize-start="resizeHeight($event, pane.split)"
                    @resize-key="handleKeydown($event, pane.split)"
                />
                <AnnotationFunctionPanel
                    :mode="pane.mode"
                    :title="titles[pane.tab]"
                    :canvas-element="props.canvasElement"
                    :front="frontTab === pane.tab"
                    dockable
                    :floating-state="floating[pane.tab]"
                    :docked-style="
                        pane.mode === 'floating'
                            ? undefined
                            : { height: (heights[pane.key] ?? 200) + 'px', flex: '0 0 auto' }
                    "
                    @activate="frontTab = pane.tab"
                >
                    <div
                        class="arp-content"
                        :class="{ 'arp-attributes-pane': pane.tab === 'attributes' }"
                    >
                        <div
                            v-if="
                                pane.tab !== 'validation' &&
                                (pane.tab !== 'attributes' || hasSelection || globalSelected)
                            "
                            :ref="hostRefs[pane.tab]"
                            class="pc-business-host"
                        />
                        <template v-else>
                            <AnnotationPanelHeader
                                :title="titles[pane.tab]"
                                :close-label="text('close') + titles[pane.tab]"
                                :close-title="text('close')"
                                @close="closePane(pane.tab)"
                                ><template #actions
                                    ><PanelModeButton
                                        :mode="pane.mode"
                                        :title="titles[pane.tab]"
                                        @change="setMode(pane.tab, $event)" /></template
                            ></AnnotationPanelHeader>
                            <template v-if="pane.tab === 'validation'">
                                <AnnotationPanelSearch
                                    v-model="keyword"
                                    :label="text('search')"
                                    :placeholder="text('placeholder')"
                                />
                                <AnnotationPanelValidation
                                    :items="validationItems"
                                    :status="text('status')"
                                    :empty-text="text(issues.length ? 'noMatch' : 'noIssues')"
                                    @select="selectValidationIssue"
                                />
                            </template>
                            <div v-else class="arp-attributes-empty">{{ text('noObject') }}</div>
                        </template>
                    </div>
                </AnnotationFunctionPanel>
            </template>
        </template>
        <template #persistent>
            <Teleport :to="targets.results"
                ><Instance v-show="hosts.results" @close="closePane('results')"
                    ><template #header-actions
                        ><PanelModeButton
                            :mode="modeFor('results')"
                            :title="titles.results"
                            @change="setMode('results', $event)" /></template></Instance
            ></Teleport>
            <Teleport :to="targets.comments"
                ><QcComments v-show="hosts.comments" @close="closePane('comments')"
                    ><template #header-actions
                        ><PanelModeButton
                            :mode="modeFor('comments')"
                            :title="titles.comments"
                            @change="setMode('comments', $event)" /></template></QcComments
            ></Teleport>
            <Teleport :to="targets.attributes"
                ><EditClass
                    v-show="hosts.attributes && !globalSelected"
                    show-close
                    @close="closePane('attributes')"
                    ><template #header-actions
                        ><PanelModeButton
                            :mode="modeFor('attributes')"
                            :title="titles.attributes"
                            @change="setMode('attributes', $event)" /></template></EditClass
            ></Teleport>
        </template>
    </AnnotationPanelDock>
</template>
<style lang="less" src="./panels.less"></style>
