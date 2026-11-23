<template>
    <ConfigProvider :locale="zhCN">
        <Editor />
    </ConfigProvider>
</template>

<script setup lang="ts">
    import { ConfigProvider } from 'ant-design-vue';
    import Editor from './components/Editor/index.vue';

    import zhCN from 'ant-design-vue/es/locale/zh_CN';
</script>
