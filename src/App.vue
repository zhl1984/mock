<script setup lang="ts">
import { computed } from 'vue'

import { theme } from 'ant-design-vue'
import enUS from 'ant-design-vue/es/locale/en_US'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { storeToRefs } from 'pinia'

import { i18n } from '@/locales'
import { useThemeStore } from '@/stores/theme'

const themeStore = useThemeStore()
const { isDark } = storeToRefs(themeStore)

const antLocale = computed(() => (i18n.global.locale.value === 'zh-CN' ? zhCN : enUS))
const themeConfig = computed(() => ({
  algorithm: isDark.value ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    colorPrimary: '#1677ff',
  },
}))

themeStore.initializeTheme()
</script>

<template>
  <ConfigProvider :locale="antLocale" :theme="themeConfig">
    <RouterView />
  </ConfigProvider>
</template>
