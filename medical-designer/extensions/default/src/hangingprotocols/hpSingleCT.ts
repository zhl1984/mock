import { Types } from '@ohif/core';
import i18n from 'i18next';

/**
 * 单视口 hanging protocol，自动匹配第一个有图像的 CT displaySet
 * 用于 chestCtAnnotation / thyroidAnnotation 等 mode，避免多视口同时加载大 volume 导致内存溢出
 */
const hpSingleCT: Types.HangingProtocol.Protocol = {
  id: 'singleCT',
  locked: true,
  name: i18n.t('Single CT', '单视口 CT'),
  icon: 'layout-grid',
  isPreset: true,
  createdDate: '2026-08-06',
  modifiedDate: '2026-08-06',
  availableTo: {},
  editableBy: {},
  numberOfPriorsReferenced: 0,
  protocolMatchingRules: [],
  toolGroupIds: ['default'],
  displaySetSelectors: {
    ctDisplaySet: {
      seriesMatchingRules: [
        {
          weight: 20,
          attribute: 'isDisplaySetFromUrl',
          constraint: { equals: true },
        },
        {
          weight: 10,
          attribute: 'Modality',
          constraint: { equals: { value: 'CT' } },
          required: true,
        },
        {
          weight: 5,
          attribute: 'numImageFrames',
          constraint: { greaterThan: { value: 0 } },
          required: true,
        },
      ],
    },
  },
  defaultViewport: {
    viewportOptions: {
      viewportType: 'stack',
      toolGroupId: 'default',
      allowUnmatchedView: true,
      syncGroups: [
        {
          type: 'hydrateseg',
          id: 'sameFORId',
          source: true,
          target: true,
          options: { matchingRules: ['sameFOR'] },
        },
      ],
    },
    displaySets: [{ id: 'ctDisplaySet', matchedDisplaySetsIndex: -1 }],
  },
  stages: [
    {
      name: 'singleCT',
      viewportStructure: {
        layoutType: 'grid',
        properties: { rows: 1, columns: 1 },
      },
      viewports: [
        {
          viewportOptions: {
            viewportType: 'stack',
            viewportId: 'default',
            toolGroupId: 'default',
            initialImageOptions: { custom: 'sopInstanceLocation' },
            syncGroups: [
              {
                type: 'hydrateseg',
                id: 'sameFORId',
                source: true,
                target: true,
              },
            ],
          },
          displaySets: [{ id: 'ctDisplaySet' }],
        },
      ],
    },
  ],
};

export default hpSingleCT;
