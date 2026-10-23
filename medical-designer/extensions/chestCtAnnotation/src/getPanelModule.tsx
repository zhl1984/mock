import React from 'react';
import ChestCtAttrsPanel from './panels/ChestCtAttrsPanel';

const getPanelModule = () => {
  const Wrapped = () => <ChestCtAttrsPanel />;

  return [
    {
      name: 'ChestCtAttrsPanel',
      iconName: 'tab-patient-info',
      iconLabel: '肺结节属性',
      label: '肺结节属性',
      component: Wrapped,
    },
  ];
};

export default getPanelModule;
