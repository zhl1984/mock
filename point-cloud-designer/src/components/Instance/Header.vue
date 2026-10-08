<template>
    <div class="instance-toolbar">
        <span class="collapse-title">
            <span class="result-classify-name limit" :title="$$('result-pre')">{{
                $$('result-pre')
            }}</span>
            ({{ objectN }})
        </span>
        <div class="tool">
            <i
                :class="
                    tState.config.showAttr
                        ? 'iconfont icon-xinxi icon active'
                        : 'iconfont icon-xinxi icon'
                "
                :title="$$('title-show-attr')"
                v-show="tState.config.enableShowAttr"
                @click.stop="onToggleAttr"
            ></i>
            <a-dropdown :trigger="['click']" v-if="canEdit() && !isPlay()">
                <i class="iconfont icon-gengduoicon icon" @click.stop></i>
                <template #overlay>
                    <div>
                        <div class="border-bottom" style="text-align: center; padding: 4px">{{
                            $$('header-Operation')
                        }}</div>
                        <a-menu @click="onMenuClick" :selectable="false">
                            <a-menu-item key="delete"> {{ $$('header-remove-all') }} </a-menu-item>
                        </a-menu>
                    </div>
                </template>
            </a-dropdown>
        </div>
    </div>
</template>

<script setup lang="ts">
    import useUI from '../../hook/useUI';
    import { useInjectEditor } from '../../state';
    import * as locale from './lang';

    let emit = defineEmits(['toggle-attr', 'delete-all']);
    defineProps<{
        objectN: number;
    }>();

    let { canEdit, isPlay } = useUI();
    let editor = useInjectEditor();
    let tState = editor.state;

    let $$ = editor.bindLocale(locale);

    function onMenuClick(item: any) {
        switch (item.key) {
            case 'delete':
                emit('delete-all');
                break;
        }
    }

    function onToggleAttr() {
        emit('toggle-attr');
    }
</script>

<style lang="less">
    .instance-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 32px;
        padding: 0 8px;
        background: #1a273a;
        flex-shrink: 0;

        .result-classify-name {
            max-width: 140px;
            vertical-align: top;
            display: inline-block;
        }

        .tool {
            display: flex;
            align-items: center;
            gap: 6px;
            .icon {
                cursor: pointer;
                &:hover,
                &.active {
                    color: #57ccef;
                }
            }
        }
    }
    .ant-dropdown {
        background: #333;
        .ant-menu {
            background-color: transparent;
        }

        .ant-menu-vertical > .ant-menu-item {
            height: 30px;
            line-height: 30px;
            color: #a7a7a7;
        }
    }
</style>
