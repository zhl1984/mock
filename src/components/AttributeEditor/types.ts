export type LabelAttributeType =
  | "number"
  | "text"
  | "date"
  | "boolean"
  | "enum"
  | "json";

export type LabelEditorAttributeOption = {
  id: string;
  displayName: string;
  exportName: string;
  value: string;
  description: string;
  isDefault: boolean;
};

export type LabelEditorAttribute = {
  id: string;
  displayName: string;
  exportName: string;
  type: LabelAttributeType;
  defaultValue?: number | string | boolean;
  maxLength?: number;
  minDate?: string;
  maxDate?: string;
  min?: number;
  max?: number;
  unit: string;
  readonly: boolean;
  required: boolean;
  optionsMultiple: boolean;
  subLine?: boolean;
  lineOptionKind?: "color" | "style";
  lineOptionEnabled?: boolean;
  children: LabelEditorAttributeOption[];
};
