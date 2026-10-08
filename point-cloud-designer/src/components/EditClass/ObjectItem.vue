<template>
    <div class="object-item">
        <div class="title2">{{ data.info }}</div>
        <a-input
            size="small"
            disabled
            :value="data.name"
            placeholder=""
        />
        <DeleteOutlined class="object-delete" v-if="canEdit()" @click="onRemove" />
    </div>
</template>

<script setup lang="ts">
    import { DeleteOutlined } from '@ant-design/icons-vue';
    import { IInstanceItem } from './type';
    import useUI from '../../hook/useUI';

    interface IProps {
        data: IInstanceItem;
    }

    // ***************Props and Emits***************
    let emit = defineEmits(['remove']);
    let props = defineProps<IProps>();
    // *********************************************

    let { canEdit } = useUI();
    function onRemove() {
        emit('remove');
    }
</script>

<style lang="less">
    .object-item {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 8px;
        align-items: center;

        .title2 {
            grid-column: 1 / -1;
        }

        .ant-input {
            width: 100%;
            background: #111c2d;
            border-color: #2a405d;
            color: #dce6f5;
            border-radius: 6px;
        }

        .object-delete {
            color: #9aacbf;
            cursor: pointer;

            &:hover {
                color: #ff6b6b;
            }
        }
    }
</style>
