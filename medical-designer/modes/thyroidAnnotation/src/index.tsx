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
 * 甲状腺超声 Mode：测量 + 分割工具 + 自研属性面板。
 * 路由：/thyroid/...
 * Query：mode=qc → 质检只读；taskId / seriesUID 预留平台深链
 * 不要与 pleura usAnnotation 混淆。
 */
const thyroidExt = {
  panel: '@ohif/extension-thyroid-annotation.panelModule.ThyroidAttrsPanel',
};

export const extensionDependencies = {
  ...basicExtensionDependencies,
  '@ohif/extension-thyroid-annotation': '^3.0.0',
  '@ohif/extension-cornerstone-dicom-seg': '^3.0.0',
};

export const thyroidLayout = {
  id: ohif.layout,
  props: {
    leftPanels: [ohif.thumbnailList],
    leftPanelResizable: true,
    rightPanels: [
      cornerstone.measurements,
      cornerstone.labelMapSegmentationPanel,
      thyroidExt.panel,
    ],
    rightPanelClosed: false,
    rightPanelResizable: true,
    viewports: [
      {
        namespace: cornerstone.viewport,
        displaySetsToDisplay: [ohif.sopClassHandler],
      },
    ],
  },
};

export const thyroidRoute = {
  path: 'template',
  layoutTemplate,
  layoutInstance: thyroidLayout,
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

  const { customizationService, uiNotificationService } = ctx.servicesManager.services;
  const { isQc, taskId, seriesUID } = readQuery();
  this.thyroidContext = { isQc, taskId, seriesUID };

  // 与 chest-ct 相同：大 volume 上自动体系统计易 OOM，标注不依赖该项
  customizationService.setCustomizations({
    'panelSegmentation.disableUpdateSegmentationStats': { $set: true },
  });

  if (isQc) {
    customizationService.setCustomizations({
      'panelMeasurement.disableEditing': { $set: true },
      'panelSegmentation.disableEditing': { $set: true },
      'thyroidAttrs.readOnly': { $set: true },
    });
    uiNotificationService?.show?.({
      title: '质检只读',
      message: 'thyroidAnnotation · mode=qc：几何不可改；属性按权限只读。',
      type: 'info',
      duration: 4000,
    });
  } else {
    customizationService.setCustomizations({
      'panelMeasurement.disableEditing': { $set: false },
      'panelSegmentation.disableEditing': { $set: false },
      'thyroidAttrs.readOnly': { $set: false },
    });
  }

  if (taskId || seriesUID) {
    // eslint-disable-next-line no-console
    console.info('[thyroidAnnotation] platform deep-link', { taskId, seriesUID, isQc });
  }
}

export const modeInstance = {
  id,
  routeName: 'thyroid',
  displayName: '甲状腺超声标注',
  hide: false,
  // 测量工具（含 Bidirectional/RectangleROI）+ 分割画刷工具条
  toolbarButtons: [
    { $reference: 'cornerstone.toolbarButtons' },
    { $reference: 'cornerstone.segmentationToolbarButtons' },
  ],
  toolbarSections: [
    { $reference: 'cornerstone.segmentationModeToolbarSections' },
    { $reference: 'cornerstone.segmentationToolbarSections' },
    {
      // 标注常用 + 基础阅片工具
      primary: [
        'Bidirectional',
        'Length',
        'RectangleROI',
        'EllipticalROI',
        'BrushTools',
        'WindowLevel',
        'Pan',
        'Zoom',
        'Capture',
        'Layout',
        'Crosshairs',
        'TrackballRotate',
        'Reset',
        'MoreTools',
      ],
      BrushTools: ['Brush', 'Eraser', 'Threshold'],
      MeasurementTools: [
        'Length',
        'Bidirectional',
        'ArrowAnnotate',
        'EllipticalROI',
        'RectangleROI',
        'CircleROI',
        'PlanarFreehandROI',
        'SplineROI',
        'LivewireContour',
      ],
      MoreTools: [
        'rotate-right',
        'flipHorizontal',
        'ImageSliceSync',
        'ReferenceLines',
        'ImageOverlayViewer',
        'StackScroll',
        'invert',
        'Probe',
        'Cine',
        'Angle',
        'CobbAngle',
        'Magnify',
        'CalibrationLine',
        'TagBrowser',
        'AdvancedMagnify',
        'WindowLevelRegion',
        'SegmentLabelTool',
        'ArrowAnnotate',
        'CircleROI',
        'PlanarFreehandROI',
        'SplineROI',
        'LivewireContour',
      ],
    },
  ],
  toolGroupAdditions: {
    default: [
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
  modeCustomizations: 'thyroidModeCustomizations',
  activatePanelTriggers: [],
  onModeEnter,
  onModeExit,
  validationTags: {
    study: [],
    series: [],
  },
  isValidMode,
  // 开发期不强制仅 US，便于用 OHIF 样例 Study 验收 Mode；上线可改 modeModalities: ['US']
  nonModeModalities: ['SM', 'ECG', 'OT', 'DOC'],
  routes: [thyroidRoute],
  extensions: extensionDependencies,
  // 用单视口默认协议，避免 @ohif/mnGrid 把多个大 series 同时挂到 4 个视口导致内存溢出
  hangingProtocol: 'default',
  sopClassHandlers: [ohif.sopClassHandler],
};

export const customizations = {
  thyroidModeCustomizations: {
    'thyroidAttrs.readOnly': false,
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
