export type TypeMapping = {
  boolean: boolean;
  color: string;
  number: number;
  array: boolean;
};

export type OptionDef<T extends keyof TypeMapping = keyof TypeMapping> = {
  type: T;
  default: TypeMapping[T];
  name: string;
  min?: number;
  max?: number;
};

export type OptionDefinitions = Record<string, OptionDef>;

export type OptionValues = Record<string, TypeMapping[keyof TypeMapping]>;

/** What learners may do outside edit mode (all true by default). schemas/chart.schema.json describes each key. */
export type TeacherOptions = {
  /** Not read by the widget. */
  showOptions: boolean;
  showData: boolean;
  showLockedOptions: boolean;
  changeData: boolean;
  changeOptions: boolean;
  addRemoveData: boolean;
};

// All chart type definitions. RegressionType is defined here directly
// to avoid a circular dependency with chart-registry.ts.
export type RegressionType = "none" | "Linear Regression" | "Polynomial Regression" | "Local Regression" | "Exponential Regression" | "Logarithmic Regression";

export interface ChartData {
  [key: string]: {
    value: number;
    color?: string;
    label?: string;
  };
}

export type ChartType =
  | "bar"
  | "bubble"
  | "pie"
  | "line"
  | "doughnut"
  | "polarArea"
  | "radar"
  | "scatter";

export type InternalChartType =
  | "Pie"
  | "Doughnut"
  | "Bar"
  | "Line"
  | "Polar Area"
  | "Radar"
  | "Vega-Lite"
  | "Map"
  | "Scatter plot";

export interface ChartDataSet {
  name: string;
  color: string;
  data: (number | string)[];
  colors: string[];
}

export interface ChartDataSets {
  labels: string[];
  sets: ChartDataSet[];
}

export interface Visualization {
  id: string;
  name: string;
  selectedType: InternalChartType;
  visibleColumns?: string[];
  xAxisIndex?: number;
  yColumns?: string[];
  xCategories?: string[];
  scaleLabel?: string;
  options?: OptionValues;
  /** Vega-Lite tabs: the spec that draws the table (schemas/chart.schema.json). Other types ignore it. */
  spec?: Record<string, unknown>;
  /** Map tabs: the region set, the column that colours the regions and the colors (schemas/chart.schema.json). Other types ignore it. */
  map?: { regions?: string; column?: string; colors?: string[] };
}

export interface ScatterDatasets {
  title: string;
  sets: ScatterDataset[];
  selected: {
    axis: { x: string; y: string };
    dataset_indexes: number[];
  };
}

interface ScatterDataset {
  color: string;
  name: string;
  ids: number[];
  labels: string[];
  typeOfEachData: ("string" | "number")[] | string[];
  dimensional_data: {
    data: (number | string)[];
    selected: boolean;
    color?: string;
  }[];
  filter: {
    label: string;
    type: "string" | "number" | "none" | string;
    index_in_labels: number;
    labelsandcolors?: { label: string; color: string }[];
    rangesandcolors?: { range: { min: number; max: number }; color: string }[];
  };
}

export interface DrawnLine {
  x1: number; y1: number; x2: number; y2: number; name?: string;
}

/**
 * The JSON object of the widget's data block (`<script type="application/json" slot="data">`). Keys a block leaves out
 * take the defaults of `defaultChartState`; `chart.optionDefinition` is derived and never saved. schemas/chart.schema.json
 * describes the authored shape.
 */
export interface ChartState {
  teacherOptions: TeacherOptions;
  scatterDatasets: ScatterDatasets;
  regressionType: RegressionType;
  scatterLines: DrawnLine[];
  hasPendingScatterChanges?: boolean;
  visualizations: Visualization[];
  activeVisualizationId: string;
  chart: {
    title: string;
    selectedType: InternalChartType;
    datasets: ChartDataSets;
    options: OptionValues;
    optionsLocked: { [key: string]: boolean };
    optionDefinition: OptionDefinitions;
  };
}
