import React from 'react';
import { MeasurementTable } from '@ohif/ui-next';
import { useSystem } from '@ohif/core';

/**
 * This is a measurement table that is designed to be nested inside
 * the accordion groups.
 */
export default function MeasurementTableNested(props) {
  const { title, items, group, customHeader } = props;
  const { commandsManager } = useSystem();
  const onAction = (e, command, uid) => {
    commandsManager.run(command, { uid, annotationUID: uid, displayMeasurements: items });
  };

  return (
    <div>
      {items?.length > 0 && (
        <div className="text-muted-foreground border-background border-b px-2 py-1.5 text-[10px] leading-relaxed">
          读法：面积(mm²)=框选区域大小；HU=CT密度（水≈0，空气≈-1000）；序列/层=所在序列号与切片。
          未命名项可点标题重命名。
        </div>
      )}
      <MeasurementTable
        title={title || '测量'}
        data={items}
        onAction={onAction}
        {...group}
        key={group.key}
      >
        <MeasurementTable.Header key="measurementTableHeader">
          {customHeader && group.isFirst && customHeader({ ...props, items: props.allItems })}
        </MeasurementTable.Header>
        <MeasurementTable.Body key="measurementTableBody" />
      </MeasurementTable>
    </div>
  );
}
