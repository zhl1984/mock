import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { Button, Header, Icons, useModal } from '@ohif/ui-next';
import { useSystem } from '@ohif/core';
import { Toolbar } from '../Toolbar/Toolbar';
import { preserveQueryParameters } from '@ohif/app';
import { Types } from '@ohif/core';
import DmHealthService, { DmHealthSnapshot } from '../services/DmHealthService';

function ViewerHeader({ appConfig }: withAppTypes<{ appConfig: AppTypes.Config }>) {
  const { servicesManager, extensionManager, commandsManager } = useSystem();
  const { customizationService } = servicesManager.services;
  const dmHealthService = servicesManager.services.dmHealthService as DmHealthService;
  const headerConfig = appConfig as AppTypes.Config & { showHeaderLogo?: boolean; showHeaderMenu?: boolean };
  const [annotationState, setAnnotationState] = useState<DmHealthSnapshot>(() => dmHealthService.getSnapshot());
  useEffect(() => {
    const subscription = dmHealthService.subscribe(DmHealthService.EVENTS.STATE_CHANGED, snapshot => setAnnotationState(snapshot as DmHealthSnapshot));
    return () => subscription.unsubscribe();
  }, [dmHealthService]);

  const navigate = useNavigate();
  const location = useLocation();
  const isChestCtMode = location.pathname.includes('chest-ct');

  const onClickReturnButton = () => {
    const { pathname } = location;
    const dataSourceIdx = pathname.indexOf('/', 1);

    const dataSourceName = pathname.substring(dataSourceIdx + 1);
    const existingDataSource = extensionManager.getDataSources(dataSourceName);

    const searchQuery = new URLSearchParams();
    if (dataSourceIdx !== -1 && existingDataSource) {
      searchQuery.append('datasources', pathname.substring(dataSourceIdx + 1));
    }
    preserveQueryParameters(searchQuery, customizationService);

    navigate({
      pathname: '/',
      search: decodeURIComponent(searchQuery.toString()),
    });
  };

  const { t } = useTranslation();
  const { show } = useModal();

  const AboutModal = customizationService.getCustomization(
    'ohif.aboutModal'
  ) as Types.MenuComponentCustomization;

  const AppearanceModal = customizationService.getCustomization(
    'ohif.appearanceModal'
  ) as Types.MenuComponentCustomization;

  const UserPreferencesModal = customizationService.getCustomization(
    'ohif.userPreferencesModal'
  ) as Types.MenuComponentCustomization;

  const menuOptions = [
    {
      title: AboutModal?.menuTitle ?? t('Header:About'),
      icon: 'info',
      onClick: () =>
        show({
          content: AboutModal,
          title: AboutModal?.title ?? t('AboutModal:About OHIF Viewer'),
          containerClassName: AboutModal?.containerClassName ?? 'max-w-md',
        }),
    },
    {
      title: UserPreferencesModal.menuTitle ?? t('Header:Preferences'),
      icon: 'settings',
      onClick: () =>
        show({
          content: UserPreferencesModal,
          title: UserPreferencesModal.title ?? t('UserPreferencesModal:User preferences'),
          containerClassName:
            UserPreferencesModal?.containerClassName ?? 'flex max-w-4xl p-6 flex-col',
        }),
    },
  ];

  const handleSave = async () => {
    try {
      const result = await dmHealthService.saveAnnotations();
      const emptyObjectCount = typeof result === 'object' && result !== null && 'emptyObjectCount' in result && typeof result.emptyObjectCount === 'number' ? result.emptyObjectCount : 0;
      commandsManager.run('displayNotification', emptyObjectCount > 0
        ? { title: '保存提示', text: `${emptyObjectCount} 个无图形对象仅保留在当前会话，绘制标注后再保存`, type: 'warning' }
        : { title: '保存成功', text: '标注已保存', type: 'success' });
    } catch (error) {
      commandsManager.run('displayNotification', { title: '保存失败', text: error instanceof Error ? error.message : '标注保存失败', type: 'error' });
    }
  };

  if (AppearanceModal) {
    menuOptions.splice(1, 0, {
      title: AppearanceModal.menuTitle ?? t('Header:Appearance'),
      icon: 'ColorChange',
      onClick: () =>
        show({
          content: AppearanceModal,
          title: AppearanceModal.title ?? t('AppearanceModal:Appearance'),
          containerClassName: AppearanceModal.containerClassName ?? 'max-w-md',
        }),
    });
  }

  if (appConfig.oidc) {
    menuOptions.push({
      title: t('Header:Logout'),
      icon: 'power-off',
      onClick: async () => {
        navigate(`/logout?redirect_uri=${encodeURIComponent(window.location.href)}`);
      },
    });
  }

  return (
    <Header
      menuOptions={menuOptions}
      isReturnEnabled={!isChestCtMode && !!appConfig.showStudyList}
      onClickReturnButton={onClickReturnButton}
      WhiteLabeling={appConfig.whiteLabeling}
      showLogo={headerConfig.showHeaderLogo !== false}
      showMenu={headerConfig.showHeaderMenu !== false}
      Secondary={<Toolbar buttonSection="secondary" />}
      PatientInfo={
        <div className="flex items-center gap-3">
          <Button
            variant="default"
            className="h-8 px-4"
            data-cy="dm-save-annotations"
            disabled={annotationState.loadStatus !== 'ready' || annotationState.isSaving || !dmHealthService.canEdit()}
            onClick={handleSave}
          >
            {annotationState.isSaving ? '保存中…' : '保存'}
          </Button>
        </div>
      }
      UndoRedo={
        <div className="text-primary hidden cursor-pointer items-center sm:flex">
          <Button
            variant="ghost"
            className="hover:bg-muted"
            data-cy="undo-btn"
            onClick={() => {
              commandsManager.run('undo');
            }}
          >
            <Icons.Undo className="" />
          </Button>
          <Button
            variant="ghost"
            className="hover:bg-muted"
            data-cy="redo-btn"
            onClick={() => {
              commandsManager.run('redo');
            }}
          >
            <Icons.Redo className="" />
          </Button>
        </div>
      }
    >
      <div className="relative flex justify-center gap-[4px]">
        <Toolbar buttonSection="primary" />
      </div>
    </Header>
  );
}

export default ViewerHeader;
