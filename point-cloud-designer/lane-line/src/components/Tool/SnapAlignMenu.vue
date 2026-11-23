<template>
    <ToolMenuList :title="$$('snap_align_title')">
        <button class="tool-menu-list__item disabled" disabled>
            <span>{{ $$('snap_align_empty') }}</span>
        </button>
    </ToolMenuList>
</template>

<script setup lang="ts">
    import { useInjectEditor } from '../../state';
    import ToolMenuList from './ToolMenuList.vue';
    import * as locale from './lang';

    const editor = useInjectEditor();
    const $$ = editor.bindLocale(locale);
</script>
