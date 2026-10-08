import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import HeaderActionIcon from '../../../src/components/Header/components/HeaderActionIcon.vue';
import FrameNavigator from '../../../src/components/Header/components/FrameNavigator.vue';
import ClipNavigator from '../../../src/components/Header/components/ClipNavigator.vue';
import HeaderStatusPill from '../../../src/components/Header/components/HeaderStatusPill.vue';

const inputNumberStub = {
    props: ['value', 'disabled'],
    emits: ['change', 'blur'],
    template:
        '<input class="input-number-stub" :disabled="disabled" :value="value" @input="$emit(\'change\', $event.target.value)" @blur="$emit(\'blur\')" />',
};

describe('Header 基础组件', () => {
    it('HeaderStatusPill 渲染状态文案、语义色和状态点', () => {
        const wrapper = mount(HeaderStatusPill, {
            props: {
                label: '未保存',
                tone: 'warning',
                dot: true,
            },
        });

        expect(wrapper.text()).toContain('未保存');
        expect(wrapper.classes()).toContain('header-status-pill--warning');
        expect(wrapper.find('.header-status-pill__dot').exists()).toBe(true);
        expect(wrapper.attributes('title')).toBe('未保存');
    });

    it('HeaderActionIcon 点击时向外触发事件，禁用时阻止触发', async () => {
        const wrapper = mount(HeaderActionIcon, {
            props: {
                title: '撤回',
                label: '撤回',
            },
            slots: {
                icon: '<span class="fake-icon"></span>',
            },
        });

        await wrapper.trigger('click');
        expect(wrapper.emitted('click')).toHaveLength(1);
        expect(wrapper.text()).toContain('撤回');

        await wrapper.setProps({ disabled: true });
        await wrapper.trigger('click');
        expect(wrapper.emitted('click')).toHaveLength(1);
        expect(wrapper.attributes('disabled')).toBeDefined();
    });

    it('FrameNavigator 按当前帧位置控制前后按钮，并透出输入事件', async () => {
        const wrapper = mount(FrameNavigator, {
            props: {
                frameIndex: 0,
                total: 3,
                value: 1,
            },
            global: {
                stubs: {
                    'a-input-number': inputNumberStub,
                },
            },
        });

        const buttons = wrapper.findAll('button');
        expect(buttons[0].attributes('disabled')).toBeDefined();
        expect(buttons[1].attributes('disabled')).toBeUndefined();

        await buttons[1].trigger('click');
        expect(wrapper.emitted('next')).toHaveLength(1);

        await wrapper.find('.input-number-stub').setValue('2');
        const blurCount = wrapper.emitted('blur')?.length || 0;
        await wrapper.find('.input-number-stub').trigger('blur');
        expect(wrapper.emitted('change')?.[0]).toEqual(['2']);
        expect(wrapper.emitted('blur')).toHaveLength(blurCount + 1);
    });

    it('ClipNavigator 按 Clip 位置禁用首末按钮，并透出切换事件', async () => {
        const wrapper = mount(ClipNavigator, {
            props: {
                clipIndex: 0,
                total: 3,
                clipName: '园区道路 A',
            },
        });

        expect(wrapper.text()).toContain('样本1');
        expect(wrapper.text()).not.toContain('Clip 1/3');
        expect(wrapper.text()).not.toContain('园区道路 A');

        const buttons = wrapper.findAll('button');
        expect(buttons[0].attributes('disabled')).toBeDefined();
        expect(buttons[1].attributes('disabled')).toBeUndefined();

        await buttons[1].trigger('click');
        expect(wrapper.emitted('next')).toHaveLength(1);

        await wrapper.setProps({ clipIndex: 2 });
        expect(wrapper.findAll('button')[1].attributes('disabled')).toBeDefined();
        expect(wrapper.findAll('button')[0].attributes('disabled')).toBeUndefined();
        await wrapper.findAll('button')[0].trigger('click');
        expect(wrapper.emitted('pre')).toHaveLength(1);
    });
});
