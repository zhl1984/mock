<template>
    <div class="name" :span="10">
        {{ displayName }}
        <span v-if="item.type === AttrType.RADIO || item.type === AttrType.MULTI_SELECTION">
            <!-- {{item.type === AttrType.RADIO ? '(Single)' : '(Multi)'}} -->
        </span>
    </div>
    <div class="value" :span="14">
        <Radio
            :disabled="!canEdit()"
            :name="item.id"
            v-model:value="item.value"
            @change="onAttChange"
            :options="displayOptions"
            v-if="item.type === AttrType.RADIO"
        />
        <Select
            :disabled="!canEdit()"
            :name="item.id"
            v-model:value="item.value"
            @change="onAttChange"
            :options="displayOptions"
            v-else-if="item.type === AttrType.DROPDOWN"
        />
        <Text
            :disabled="!canEdit()"
            :name="item.id"
            v-model:value="item.value"
            @change="onAttChange"
            v-else-if="item.type === AttrType.TEXT"
        />
        <Check
            :disabled="!canEdit()"
            :name="item.id"
            v-model:value="item.value"
            @change="onAttChange"
            :options="displayOptions"
            v-else-if="item.type === AttrType.MULTI_SELECTION"
        />
    </div>
</template>

<script setup lang="ts">
    import { computed } from 'vue';
    import { AttrType, IAttr } from 'pc-editor';

    import Radio from '../MainView/sub/Radio.vue';
    import Select from '../MainView/sub/Select.vue';
    import Text from '../MainView/sub/Text.vue';
    import Check from '../MainView/sub/Check.vue';

    import useUI from '../../hook/useUI';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';

    interface IAttrItem extends IAttr {
        value: any;
    }

    interface IProps {
        item: IAttrItem;
    }

    // ***************Props and Emits***************
    let emit = defineEmits(['change']);
    let props = defineProps<IProps>();
    // *********************************************

    let { canEdit } = useUI();
    let editor = useInjectEditor();
    let $$ = editor.bindLocale(locale);

    const textLocaleKeyMap: Record<string, keyof typeof locale.en> = {
        occlusion: 'attr-label-occlusion',
        confidence: 'attr-label-confidence',
        yes: 'attr-value-yes',
        no: 'attr-value-no',
        high: 'attr-value-high',
        medium: 'attr-value-medium',
        low: 'attr-value-low',
    };

    let displayName = computed(() => localizeAttrText(props.item.label || props.item.name));
    let displayOptions = computed(() =>
        (props.item.options || []).map((option) => ({
            ...option,
            label: localizeAttrText(option.label || option.value),
        })),
    );

    function localizeAttrText(value: unknown) {
        let text = `${value || ''}`;
        let key = textLocaleKeyMap[text.trim().toLowerCase()];
        return key ? $$(key) || text : text;
    }

    function onAttChange(...args: any[]) {
        emit('change', ...args);
    }
</script>

<style lang="less"></style>
