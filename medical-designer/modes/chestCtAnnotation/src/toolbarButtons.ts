import type { Button } from '@ohif/core/types';

/**
 * 胸部CT 主栏按钮：掩膜画刷/掩膜橡皮 + 画框跨层复制。
 * 画刷仅在当前肺结节对象上使用；复制走 copyChestCtMeasurementAdjacent。
 */
const chestCtToolbarButtons: Button[] = [
  {
    id: 'ChestCtBrush',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-brush',
      label: '智能勾画',
      tooltip: '按局部 CT 值自动扩展当前肺结节掩膜，适合初始勾画',
      commands: [
        {
          commandName: 'startChestCtMaskBrush',
        },
      ],
    },
  },
  {
    id: 'ChestCtBrushRefine',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-brush',
      label: '精细修补',
      tooltip: '使用小画刷补齐或修正当前对象掩膜边缘',
      commands: [{ commandName: 'startChestCtMaskRefine' }],
    },
  },
  {
    id: 'ChestCtEraser',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'icon-tool-eraser',
      label: '擦除掩膜',
      tooltip: '擦除当前肺结节对象掩膜的多余区域',
      commands: [
        {
          commandName: 'startChestCtMaskEraser',
        },
      ],
    },
  },
  {
    id: 'ChestCtCopyPrevSlice',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'content-prev',
      label: '复制上',
      tooltip: '把选中的画框/双向测量复制到上一层',
      commands: [
        {
          commandName: 'copyChestCtMeasurementAdjacent',
          commandOptions: { direction: -1 },
        },
      ],
    },
  },
  {
    id: 'ChestCtCopyNextSlice',
    uiType: 'ohif.toolButton',
    props: {
      icon: 'content-next',
      label: '复制下',
      tooltip: '把选中的画框/双向测量复制到下一层',
      commands: [
        {
          commandName: 'copyChestCtMeasurementAdjacent',
          commandOptions: { direction: 1 },
        },
      ],
    },
  },
];

export default chestCtToolbarButtons;
