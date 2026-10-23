import React from 'react';
import ThyroidAttrsPanel from './panels/ThyroidAttrsPanel';

const getPanelModule = () => {
  const Wrapped = () => <ThyroidAttrsPanel />;

  return [
    {
      name: 'ThyroidAttrsPanel',
      iconName: 'tab-patient-info',
      iconLabel: '甲状腺属性',
      label: '甲状腺属性',
      component: Wrapped,
    },
  ];
};

export default getPanelModule;
