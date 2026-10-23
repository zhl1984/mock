import { id } from './id';
import { initToolGroups } from '@ohif/mode-segmentation';
import {
  ohif,
  cornerstone,
  extensionDependencies as basicExtensionDependencies,
  isValidMode,
  onModeEnter as basicOnModeEnter,
  onModeExit,
  layoutTemplate,
  modeFactory,
} from '@ohif/mode-basic';

/**
 * 胸部CT肺结节 Mode：测量 + 分割工具 + 自研属性面板。
 * 路由：/chest-ct/...
 * Query：mode=qc → 质检只读；taskId / seriesUID 预留平台深链
 * modality 偏 CT；不要与 thyroidAnnotation / usAnnotation 混用。
 */
const chestCtExt = {
  panel: '@ohif/extension-default.panelModule.dmLabelPanel',
};

export const extensionDependencies = {
  ...basicExtensionDependencies,
  '@ohif/extension-chest-ct-annotation': '^3.0.0',
  '@ohif/extension-cornerstone-dicom-seg': '^3.0.0',
};

export const chestCtLayout = {
  id: ohif.layout,
  props: {
    leftPanels: [],
    rightPanels: [chestCtExt.panel],
    rightPanelClosed: typeof window !== 'undefined' && window.innerWidth < 768,
    rightPanelResizable: true,
    rightPanelInitialExpandedWidth: 280,
    rightPanelMinimumExpandedWidth: 260,
    viewports: [
      {
        namespace: cornerstone.viewport,
        displaySetsToDisplay: [ohif.sopClassHandler],
      },
    ],
  },
};

export const chestCtRoute = {
  path: 'template',
  layoutTemplate,
  layoutInstance: chestCtLayout,
};

function readQuery() {
  if (typeof window === 'undefined') {
    return { isQc: false, taskId: '', seriesUID: '' };
  }
  const qs = new URLSearchParams(window.location.search);
  return {
    isQc: qs.get('mode') === 'qc',
    taskId: qs.get('taskId') || '',
    seriesUID: qs.get('seriesUID') || '',
  };
}

export function onModeEnter(ctx: withAppTypes) {
  basicOnModeEnter.call(this, ctx);

  const { servicesManager, commandsManager } = ctx as withAppTypes;
  const { customizationService, uiNotificationService } = servicesManager.services;
  const { isQc, taskId, seriesUID } = readQuery();
  this.chestCtContext = { isQc, taskId, seriesUID };

  // 测量已被 basicOnModeEnter 清空：同步清空结节壳，避免幽灵对象
  try {
    commandsManager?.runCommand?.('resetChestCtNoduleStore');
  } catch {
    /* ignore */
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('../../../extensions/chestCtAnnotation/src/utils/activeNoduleStore');
    mod.clearAllShells?.();
  } catch {
    /* MEASUREMENTS_CLEARED / panel 也会清 */
  }

  customizationService.setCustomizations({
    'panelSegmentation.disableUpdateSegmentationStats': { $set: true },
    // 右侧层进度条：琥珀色短横标出有画框/测径/mask 的层，点击可跳转
    'viewportScrollbar.showAnnotatedMarkers': { $set: true },
  });

  if (isQc) {
    customizationService.setCustomizations({
      'panelMeasurement.disableEditing': { $set: true },
      'panelSegmentation.disableEditing': { $set: true },
      'chestCtAttrs.readOnly': { $set: true },
    });
    uiNotificationService?.show?.({
      title: '质检只读',
      message: 'chestCtAnnotation · mode=qc：几何不可改；属性按权限只读。',
      type: 'info',
      duration: 4000,
    });
  } else {
    customizationService.setCustomizations({
      'panelMeasurement.disableEditing': { $set: false },
      'panelSegmentation.disableEditing': { $set: false },
      'chestCtAttrs.readOnly': { $set: false },
    });
  }

  if (taskId || seriesUID) {
    // eslint-disable-next-line no-console
    console.info('[chestCtAnnotation] platform deep-link', { taskId, seriesUID, isQc });
  }
}

function chestCtOnModeExit(ctx: withAppTypes) {
  try {
    (ctx as any).commandsManager?.runCommand?.('resetChestCtNoduleStore');
  } catch {
    /* ignore */
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('../../../extensions/chestCtAnnotation/src/utils/activeNoduleStore');
    mod.clearAllShells?.();
  } catch {
    /* ignore */
  }
  onModeExit.call(this, ctx);
}

export const modeInstance = {
  id,
  routeName: 'chest-ct',
  displayName: '胸部CT肺结节标注',
  hide: false,
  // 测量工具（含 Bidirectional/RectangleROI）+ 分割画刷工具条
  toolbarButtons: [{ $reference: 'cornerstone.toolbarButtons' }],
  toolbarSections: [
    {
      primary: [
        'Length',
        'Zoom',
        'Pan',
        'TrackballRotate',
        'WindowLevel',
        'Capture',
        'Layout',
        'Crosshairs',
        'Reset',
      ],
    },
  ],
  toolGroupAdditions: {
    default: [
      {
        // segmentation initToolGroups 缺的基础测量/阅片工具补齐
        passive: [
          { toolName: 'Length' },
          { toolName: 'Bidirectional' },
          { toolName: 'ArrowAnnotate' },
          { toolName: 'EllipticalROI' },
          { toolName: 'RectangleROI' },
          { toolName: 'CircleROI' },
          { toolName: 'PlanarFreehandROI' },
          { toolName: 'SplineROI' },
          { toolName: 'LivewireContour' },
          { toolName: 'Angle' },
          { toolName: 'CobbAngle' },
          { toolName: 'Probe' },
          { toolName: 'Magnify' },
          { toolName: 'CalibrationLine' },
          { toolName: 'WindowLevelRegion' },
        ],
        enabled: [{ toolName: 'ImageOverlayViewer' }, { toolName: 'ReferenceLines' }],
      },
    ],
    mpr: [
      {
        passive: [
          { toolName: 'Length' },
          { toolName: 'Bidirectional' },
          { toolName: 'ArrowAnnotate' },
          { toolName: 'EllipticalROI' },
          { toolName: 'RectangleROI' },
          { toolName: 'CircleROI' },
          { toolName: 'PlanarFreehandROI' },
          { toolName: 'SplineROI' },
          { toolName: 'LivewireContour' },
          { toolName: 'Angle' },
          { toolName: 'CobbAngle' },
          { toolName: 'Probe' },
          { toolName: 'Magnify' },
          { toolName: 'CalibrationLine' },
          { toolName: 'WindowLevelRegion' },
        ],
        enabled: [{ toolName: 'ImageOverlayViewer' }, { toolName: 'ReferenceLines' }],
      },
    ],
    SRToolGroup: [],
    volume3d: [],
  },
  initToolGroups,
  modeCustomizations: 'chestCtModeCustomizations',
  activatePanelTriggers: [],
  onModeEnter,
  onModeExit: chestCtOnModeExit,
  validationTags: {
    study: [],
    series: [],
  },
  isValidMode,
  // 开发期不强制仅 CT，便于用 OHIF 样例 Study 验收 Mode；上线可改 modeModalities: ['CT']
  nonModeModalities: ['SM', 'ECG', 'OT', 'DOC'],
  routes: [chestCtRoute],
  extensions: extensionDependencies,
  // 用单视口 singleCT 协议，自动匹配第一个 CT series 挂到单视口
  // 避免 @ohif/mnGrid 把多个大 CT series 同时挂到 4 个视口
  // 导致 volume 数据 postMessage 到 web worker 时内存溢出（DataCloneError out of memory）
  hangingProtocol: 'singleCT',
  sopClassHandlers: [ohif.sopClassHandler],
};

export const customizations = {
  chestCtModeCustomizations: {
    'chestCtAttrs.readOnly': false,
    // 避免大 CT volume 上点分割面板时计算体系统计导致 ArrayBuffer OOM
    'panelSegmentation.disableUpdateSegmentationStats': true,
  },
};

const mode = {
  id,
  modeFactory,
  modeInstance,
  extensionDependencies,
  customizations,
};

export default mode;
export { initToolGroups };
