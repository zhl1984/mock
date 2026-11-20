import { inject, type ComputedRef, type InjectionKey, type Ref } from 'vue';
import type { FunctionPanelMode } from '../../../../src/views/image-annotation-workbench/useFunctionPanels';
/** Global attributes and ordinary objects occupy one property pane without duplicating forms. */
export interface PropertyPanelBridge {
    globalSelected: Ref<boolean>;
    host: ComputedRef<HTMLElement | undefined>;
    mode: ComputedRef<FunctionPanelMode>;
    open(): void;
    close(): void;
    setMode(mode: FunctionPanelMode): void;
}
export const propertyPanelKey: InjectionKey<PropertyPanelBridge> = Symbol(
    'point-cloud-property-panel',
);
/** The legacy standalone global form keeps working when no docking host is present. */
export function usePropertyPanel() {
    return inject(propertyPanelKey, undefined);
}
