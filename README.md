<!-- webwriter:metadata:start -->
# Chart (`@webwriter/chart@2.4.0`)
[License: MIT](LICENSE) · Version 2.4.0 · `npm install @webwriter/chart`

Create and edit charts from data with an interactive visual editor.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
`<webwriter-chart>` suits one table of a few columns and up to a few dozen rows. All its tabs show that table, so other data needs another widget.

### Markup
- A table in `chart.datasets` and the chart tabs in `visualizations` are usually enough, as in the radar chart example. With `yColumns`, a tab shows only those columns, so one tab can draw one column as a Line and another tab a second column as Bars.
- `labels` has one name per `data` cell of a row; the row's own label is its `name`, which gets no entry in `labels`.
- The tab that opens draws with `chart.options`; its own `options` apply only after a tab switch, so give the opening tab's options in both places.
- For a scatter plot task, put the two number columns in the table, pick them with `scatter-x` and `scatter-y`, and open the Scatter plot with `showchart` and `"activeVisualizationId":"viz-scatterplot-fixed"`. Its model is `regressionType`; its options go in `chart.options`.
- A tab with `"selectedType": "Vega-Lite"` draws its `spec`, a Vega-Lite 6 spec (unit, layer, concat or facet; no `$schema`), from the table: `{"name": "table"}` has one record per cell (`row`, `rowIndex`, `column`, `columnIndex`, `value`, `text`), `{"name": "rows"}` one record per row (`row`, `rowIndex` and a field per column label). A spec without `data` reads `table`. Both follow edits of the table. Use `"width": "container"` to fill the tab, sort by `rowIndex` and `columnIndex`, filter rows by `rowIndex`, and give colors with a color scale: row colors are not applied. Field names escape `.`, `[`, `]` and `\` with a backslash, as in `"Weg\\.Zeit"`; in `rows`, the fields `row` and `rowIndex` hide columns of these names. See the climate diagram example.
- A tab with `"selectedType": "Map"` colours regions by a column of the table: each row is a region, named by its code or name. `"map": {"regions": "world"}` shows the countries of the world (ISO 3166-1 alpha-2 or alpha-3 codes, English, German or local names); an ISO 3166-1 alpha-2 code such as `"DE"`, `"AT"`, `"CH"` or `"US"` shows the states, Länder, cantons or provinces of that country (ISO 3166-2 codes such as `DE-BY` or `BY`, or names). Case, accents and punctuation do not count. `column` names the column that colours the map (default: the first); numbers give a colour scale from the first to the last of 2 or 3 `colors` (`#rrggbb`), other texts a colour per text. Rows that name no region are listed under the map and in its table.
- A block that opens on the Scatter plot must hold every top-level key (`teacherOptions` with all six keys, `showOptions` included although it is not read, `regressionType`, `scatterLines`, `visualizations`, `activeVisualizationId`) and `chart` with `selectedType`, `title`, `datasets`, `options` and `optionsLocked`, as the exercise snippets do. Otherwise the widget writes the missing defaults into the block when it loads.

### Limitations
- `changeData` set to false freezes the table's values. Learners can still add, move and delete points in the Scatter plot and pick its axes, but Apply Changes to Data, which writes plot edits into the table, needs both `changeData` and `addRemoveData`.
- The Scatter plot shows only number cells: it cannot plot a text column or a single axis, and it plots an empty cell (`null`) at 0.
- Only chart tab names are saved; the Data and Scatter plot tabs keep their names.
- A Vega-Lite spec draws only the widget's table and inline `values`: it cannot load data, images or links. The tab shows why instead of a chart for a spec over 64 KiB of JSON, one that does not compile, and one that holds `url`, `href`, `usermeta`, CSS `url()` in any text, a cursor other than a keyword, a parameter named `cursor`, the `graticule` generator or a `sequence` of more than 10,000 values. Expressions run in Vega's interpreter without access to constructors, prototypes or the page. The CSV export holds the table, not what a spec computes.
- A map shows countries (Natural Earth 1:50 million) and first-level subdivisions (1:10 million, simplified), with disputed borders as Natural Earth draws them; Natural Earth data is in the public domain. Antarctica, remote islands and overseas parts of a country (such as France's overseas regions on the map of France) are not drawn; their rows are listed under the map. Regions cannot be zoomed or labelled, and a map shows one column.

### Use
Authors type the table in the Data tab or import CSV (comma, semicolon or tab separated) or the first sheet of an `.xlsx` file; every change is saved to the data block. The widget converts to and from a table (first row: title and column names; first column: row names) and exports CSV and a PNG of the chart on screen; these keep only values and names.

A new Map tab shows the countries of the world. Its toolbar picks the regions (the world or a country's subdivisions), the column that colours the map and, where rows may be added, adds a row for each region that the table lacks, named in the reader's language. The table behind the map lists all rows for screen readers.

A new Vega-Lite tab draws the table as grouped bars. Its spec opens as JSON with Chart settings in the tab's toolbar (where `changeOptions` allows); Apply or Ctrl+Enter saves it, and the tab shows why a spec cannot be drawn.

Keyboard: in the scatter plot, the arrow keys move between points, Enter or Space selects one, Shift with an arrow key moves the selection, L connects the selected points with a line, Delete removes the selected point or line, and Escape clears the selection. F2 renames the focused tab. Touch: a double tap selects a point to drag.

Layout: 300 to 2100 px wide; below 600 px the controls wrap. Print: the chart of the open tab at page width (a map and a Vega-Lite spec with `"width": "container"` as well). Map data is loaded only when a map shows it: about 35 KB (gzip) for the world, at most 23 KB for a country's subdivisions.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script and a stylesheet. From a CDN:

```html
<link href="https://cdn.jsdelivr.net/npm/@webwriter/chart/dist/widgets/webwriter-chart.css" rel="stylesheet">
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/chart/dist/widgets/webwriter-chart.js"></script>
<webwriter-chart></webwriter-chart>
```

With a bundler, run `npm install @webwriter/chart` and import `@webwriter/chart/widgets/webwriter-chart.js`.

## `WebwriterChart` (`<webwriter-chart>`)

Shows one small table as charts that learners read, switch and explore: a Data tab, a Scatter plot with regression models and drawn lines, and chart tabs of the types Bar, Line, Pie, Doughnut, Polar Area, Radar, Map, which colours countries or the states and provinces of a country by a column, and Vega-Lite, whose spec can draw the table as nearly any chart (stacked, horizontal or combined bars, areas, a second value axis, bubbles, stock charts, histograms, box plots). Use it to compare chart types for the same data or to analyse how two number columns relate. It does not check answers: put tasks in the surrounding text.

All content is one child `<script type="application/json" slot="data">`: the table in `chart.datasets`, the chart tabs in `visualizations`, learner permissions in `teacherOptions`. Without `showchart` the Data tab opens.

All content is one child `<script type="application/json" slot="data">`: the table in `chart.datasets`, the chart tabs in `visualizations`, learner permissions in `teacherOptions`. Without `showchart` the Data tab opens.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `showchart` | `boolean` | Opens the tab named by `activeVisualizationId` in the data block instead of the Data tab. Follows the reader's tab. | `false` |
| `showdata` | `boolean` | Set by the widget while the Data tab is open; markup cannot turn it off. Use `showchart` instead. | `true` |
| `scatterXAxis` (`scatter-x`) | `number` | Zero-based index of the column in `chart.datasets.labels` that the Scatter plot puts on the x axis, such as `0`; the column should hold numbers. An index outside the columns means 0. | `0` |
| `scatterYAxis` (`scatter-y`) | `number` | Zero-based index of the column on the y axis of the Scatter plot, such as `1`; it must differ from `scatter-x`. An equal or outside index means column 1, or 0 when `scatter-x` is not 0. | `1` |
| `data-from` | `#id[signal]` | Shows another widget's table, such as `#sim[history]`, in place of the saved one while connected: its first column holds the row names, the others become the columns. The saved table returns when the source goes. A table with fewer than two columns or no row is ignored. Reads a signal of shape table. | - |

**Data block:** The table, the chart tabs, the Scatter plot's model and lines, and what learners may change.

<details>
<summary>JSON Schema</summary>

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://cdn.jsdelivr.net/npm/@webwriter/chart@2/schemas/chart.schema.json",
  "title": "Chart data block",
  "description": "The content of <webwriter-chart>: a table, the chart tabs that show it, the Scatter plot's model and lines, and what learners may change. Every key is optional and takes its default when left out.",
  "type": "object",
  "properties": {
    "chart": {
      "type": "object",
      "description": "The table and the options of the tab that opens.",
      "properties": {
        "title": {
          "type": "string",
          "description": "Shown above the table; also the charts' accessible name and the export file name. Default: \"My Chart\", localized."
        },
        "datasets": {
          "type": "object",
          "description": "The table. Default: empty.",
          "required": [
            "labels",
            "sets"
          ],
          "examples": [
            {
              "labels": [
                "Boys",
                "Girls"
              ],
              "sets": [
                {
                  "name": "Class A",
                  "data": [
                    12,
                    14
                  ],
                  "colors": []
                },
                {
                  "name": "Class B",
                  "data": [
                    11,
                    15
                  ],
                  "colors": []
                }
              ]
            }
          ],
          "properties": {
            "labels": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "Column names, one per cell of each row's data; a row's name is not a cell and gets no label. scatter-x, scatter-y and xAxisIndex count the labels from 0."
            },
            "sets": {
              "type": "array",
              "description": "The rows; in the Scatter plot, each row is a point.",
              "items": {
                "type": "object",
                "required": [
                  "name",
                  "data",
                  "colors"
                ],
                "properties": {
                  "name": {
                    "type": "string",
                    "description": "Row name: x label (xAxisIndex -1), series (-2), Polar Area sector, Radar shape or Scatter plot point."
                  },
                  "color": {
                    "type": "string",
                    "pattern": "^#[0-9a-fA-F]{6}$",
                    "description": "Row color for the Scatter plot and for Bar and Line with xAxisIndex -2; other charts use the theme palette. Default: a palette color."
                  },
                  "colors": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "description": "Per-column colors, not drawn: the Data tab needs the array to add and delete columns and fills it from color with the next edit, so [] is enough."
                  },
                  "data": {
                    "type": "array",
                    "items": {
                      "type": [
                        "number",
                        "string",
                        "null"
                      ]
                    },
                    "description": "One cell per label, best as JSON numbers. Text that reads as a number, such as \"14.3\", counts as that number; other text (also \"14,3\") and null count as 0 in the charts, text can be x labels (xAxisIndex), and the Scatter plot skips points with such text and plots null at 0."
                  }
                }
              }
            }
          }
        },
        "options": {
          "type": "object",
          "description": "Options of the tab that activeVisualizationId names (unset keys: its type's defaults). That chart tab draws with these, not its own options, until the reader switches tabs. The Scatter plot keeps its options only here: opening a chart tab replaces them.",
          "properties": {
            "borderRadius": {
              "type": "number",
              "minimum": 0,
              "maximum": 10,
              "default": 0,
              "description": "Bar, Pie, Doughnut, Polar Area: corner radius in px."
            },
            "borderWidth": {
              "type": "number",
              "minimum": 0,
              "maximum": 5,
              "description": "Outline (Line: line) width in px. Default 2 for Line, else 1."
            },
            "filled": {
              "type": "boolean",
              "default": false,
              "description": "Bar, Polar Area: solid fill."
            },
            "fill": {
              "type": "boolean",
              "default": false,
              "description": "Radar: stronger fill."
            },
            "pointRadius": {
              "type": "number",
              "minimum": 0,
              "maximum": 10,
              "default": 3,
              "description": "Line, Radar: point size in px."
            },
            "smoothTheLine": {
              "type": "boolean",
              "default": false,
              "description": "Line, Radar: curved lines."
            },
            "dynamicSize": {
              "type": "boolean",
              "default": true,
              "description": "Bar, Line, Polar Area: fit the scale to the data; false uses scaleMin, scaleMax and scaleStepSize, which the settings dialog does not offer."
            },
            "scaleMin": {
              "type": "number",
              "default": 0,
              "description": "Lowest value of the fixed scale."
            },
            "scaleMax": {
              "type": "number",
              "default": 100,
              "description": "Highest value of the fixed scale."
            },
            "scaleStepSize": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "Tick step of the fixed scale. Default 10 for Polar Area, else 5."
            },
            "showCorrelation": {
              "type": "boolean",
              "default": false,
              "description": "Scatter plot: Pearson r, Spearman ρ and the model's R² below the plot."
            },
            "showOutliers": {
              "type": "boolean",
              "default": false,
              "description": "Scatter plot: ring points far from the model."
            },
            "showMean": {
              "type": "boolean",
              "default": false,
              "description": "Scatter plot: dashed lines at the mean x and y."
            },
            "showGrid": {
              "type": "boolean",
              "default": true,
              "description": "Scatter plot: grid lines."
            },
            "snapToGrid": {
              "type": "boolean",
              "default": false,
              "description": "Scatter plot: moved and added points snap to the grid."
            },
            "animation": {
              "type": "boolean",
              "default": false,
              "description": "Scatter plot: dotted lines grow from the axes to each point."
            },
            "polynomialDegree": {
              "type": "integer",
              "minimum": 1,
              "maximum": 6,
              "default": 2,
              "description": "Degree of the Polynomial Regression."
            },
            "loessSpan": {
              "type": "number",
              "minimum": 15,
              "maximum": 100,
              "default": 50,
              "description": "Local Regression: percentage of the points in each local fit."
            }
          }
        },
        "optionsLocked": {
          "type": "object",
          "additionalProperties": {
            "type": "boolean"
          },
          "description": "Options that keep their value from options and that learners cannot change, as key: true, such as {\"showCorrelation\": true}; listRegressionLine locks the regression model."
        },
        "selectedType": {
          "enum": [
            "Bar",
            "Line",
            "Pie",
            "Doughnut",
            "Polar Area",
            "Radar",
            "Map",
            "Vega-Lite",
            "Scatter plot"
          ],
          "description": "Type of the open tab; the widget sets it."
        }
      }
    },
    "visualizations": {
      "type": "array",
      "description": "Chart tabs after Data and Scatter plot; learners can always switch, add, rename and close them. Default: one Bar tab \"Chart 1\", id viz-1.",
      "items": {
        "type": "object",
        "required": [
          "id",
          "name",
          "selectedType"
        ],
        "properties": {
          "id": {
            "type": "string",
            "description": "Unique id, such as viz-2."
          },
          "name": {
            "type": "string",
            "description": "Tab label. A leading word Chart follows the reader's language."
          },
          "selectedType": {
            "enum": [
              "Bar",
              "Line",
              "Pie",
              "Doughnut",
              "Polar Area",
              "Radar",
              "Map",
              "Vega-Lite"
            ],
            "description": "Bar, Line: x labels on the x axis, one bar or line per series. Pie, Doughnut: a segment per x label, a ring per series. Polar Area: a sector per row. Radar: a spoke per column, a shape per row. Map: a region per row, coloured by one column (see map). Vega-Lite: what spec draws. xAxisIndex, yColumns, xCategories, scaleLabel and options apply to neither Map nor Vega-Lite."
          },
          "xAxisIndex": {
            "type": "integer",
            "minimum": -2,
            "default": -1,
            "description": "-1: row names are the x labels, columns the series. -2: column names are the x labels, rows the series. 0 or more: that column's values are the x labels, the other columns the series. Bar, Line, Pie and Doughnut add up equal x labels. Polar Area: sectors valued by that column, by the row total (-1), or column totals (-2). Radar: 0 or more names the shapes by that column."
          },
          "yColumns": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "default": [],
            "description": "Bar, Line, Pie, Doughnut: series to show, by column name (row name with xAxisIndex -2). Empty: all."
          },
          "xCategories": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "default": [],
            "description": "Column names to keep as Radar spokes, or as x labels with xAxisIndex -2. Empty: all."
          },
          "scaleLabel": {
            "type": "string",
            "description": "Polar Area: unit after the outermost scale tick."
          },
          "options": {
            "$ref": "#/properties/chart/properties/options",
            "description": "This tab's options; default: those of its type."
          },
          "spec": {
            "$ref": "#/$defs/vegaLiteSpec"
          },
          "map": {
            "type": "object",
            "additionalProperties": false,
            "description": "Map: what the map shows. Each row is a region, named by a code or by a name in English, German or the region's own language, such as DE, DEU, Deutschland, Bayern or DE-BY; case, accents and punctuation do not count. Rows that name no region of the map, and later rows that name a region again, are listed under the map and in its table.",
            "properties": {
              "regions": {
                "type": "string",
                "pattern": "^(world|[A-Za-z]{2})$",
                "default": "world",
                "description": "world: the countries of the world, named by ISO 3166-1 alpha-2 or alpha-3 codes or names. An ISO 3166-1 alpha-2 code: the first-level subdivisions of that country, such as the states of US, the Länder of DE and AT or the cantons of CH, named by ISO 3166-2 codes (US-CA, or CA alone) or names. Where the widget has no map of a country's subdivisions, it shows the table."
              },
              "column": {
                "type": "string",
                "description": "Name of the column that colours the regions; default: the first. Numbers in the cells of all matched rows give a colour scale; otherwise each distinct text gets a colour of its own."
              },
              "colors": {
                "type": "array",
                "items": {
                  "type": "string",
                  "pattern": "^#[0-9A-Fa-f]{6}$"
                },
                "minItems": 2,
                "maxItems": 3,
                "description": "Colours of the scale of numbers, from the least to the largest value; with three, the middle colour stands at the middle of the values. Default: from a pale tint to the theme's accent colour."
              }
            }
          }
        }
      }
    },
    "activeVisualizationId": {
      "type": "string",
      "default": "viz-1",
      "description": "Tab that showchart opens: a visualizations id, or viz-scatterplot-fixed for the Scatter plot; otherwise the first chart tab. Follows the reader's tab."
    },
    "regressionType": {
      "type": "string",
      "default": "none",
      "description": "Model that the Scatter plot draws with its formula. Exponential ignores points with y ≤ 0, Logarithmic with x ≤ 0.",
      "anyOf": [
        {
          "enum": [
            "none",
            "Linear Regression",
            "Polynomial Regression",
            "Local Regression",
            "Exponential Regression",
            "Logarithmic Regression"
          ]
        },
        {
          "deprecated": true,
          "description": "Older names, read as linear, polynomial of degree 2, local, or with spaces for underscores.",
          "anyOf": [
            {
              "enum": [
                "linear",
                "quadratic",
                "loess"
              ]
            },
            {
              "pattern": "^[A-Z][a-z]+_Regression$"
            }
          ]
        }
      ]
    },
    "scatterLines": {
      "type": "array",
      "default": [],
      "description": "Lines in the Scatter plot, in data units, such as a guessed trend. Learners can draw, move and delete lines.",
      "items": {
        "type": "object",
        "required": [
          "x1",
          "y1",
          "x2",
          "y2"
        ],
        "properties": {
          "x1": {
            "type": "number",
            "description": "First end, x."
          },
          "y1": {
            "type": "number",
            "description": "First end, y."
          },
          "x2": {
            "type": "number",
            "description": "Second end, x."
          },
          "y2": {
            "type": "number",
            "description": "Second end, y."
          },
          "name": {
            "type": "string",
            "description": "Legend label. Default: \"Line n\"."
          }
        }
      }
    },
    "teacherOptions": {
      "type": "object",
      "description": "What learners may do; ignored while editing. Each key defaults to true.",
      "properties": {
        "changeData": {
          "type": "boolean",
          "description": "Edit title, names, values and colors in the Data tab. Learners can always add, move and delete Scatter plot points, but Apply Changes to Data, which writes them into the table, needs changeData and addRemoveData; so false freezes the table's values."
        },
        "addRemoveData": {
          "type": "boolean",
          "description": "Add, delete and clear rows and columns."
        },
        "changeOptions": {
          "type": "boolean",
          "description": "Change the type, axes, filters and settings of chart tabs and the Scatter plot's model and options (not its axes)."
        },
        "showData": {
          "type": "boolean",
          "description": "Show the table; false shows the chart in its place and turns off bar chart tooltips."
        },
        "showLockedOptions": {
          "type": "boolean",
          "description": "List locked options, disabled, in the settings dialog."
        },
        "showOptions": {
          "type": "boolean",
          "deprecated": true,
          "description": "Not read; a block that opens on the Scatter plot still lists it, since the widget writes any missing teacherOptions key back into the block when it loads."
        }
      }
    },
    "scatterDatasets": {
      "type": "object",
      "deprecated": true,
      "description": "Version 1 scatter points: when the Scatter plot opens, they replace the table. The current form is derived and not saved."
    },
    "hasPendingScatterChanges": {
      "type": "boolean",
      "deprecated": true,
      "description": "Ignored; removed with the next change."
    }
  },
  "$defs": {
    "vegaLiteSpec": {
      "type": "object",
      "description": "Vega-Lite tabs: a Vega-Lite 5 or 6 spec (unit, layer, concat or facet; no $schema needed) that draws the table, as SVG with the spec's description, its title or chart.title as accessible name. \"width\": \"container\" fills the tab and, in print, the page width. A spec without data reads the table dataset. Field names escape . [ ] and \\ with a backslash, such as \"Weg\\\\.Zeit\". Row colors are not applied: give a color scale. Other types ignore spec and keep it, so switching back restores it. Default for a new Vega-Lite tab: grouped bars, a group per column and a bar per row. The tab shows the reason instead of a chart for a spec that does not compile or that the restrictions refuse: over 64 KiB of JSON (UTF-8); url anywhere (data, images); href; usermeta; CSS url() in any string; a cursor other than a keyword; a parameter named cursor; the graticule generator; a sequence generator of more than 10000 values. Inline values, top-level datasets and the sphere generator are allowed. Expressions run in Vega's interpreter and cannot read constructors, prototypes, functions or page objects.",
      "examples": [
        {
          "data": {
            "name": "table"
          },
          "mark": "bar",
          "encoding": {
            "x": {
              "field": "column",
              "type": "nominal",
              "sort": {
                "field": "columnIndex",
                "op": "min"
              },
              "title": null
            },
            "xOffset": {
              "field": "row",
              "sort": {
                "field": "rowIndex",
                "op": "min"
              }
            },
            "y": {
              "field": "value",
              "type": "quantitative",
              "title": null
            },
            "color": {
              "field": "row",
              "type": "nominal",
              "sort": {
                "field": "rowIndex",
                "op": "min"
              },
              "title": null
            }
          }
        }
      ],
      "properties": {
        "data": {
          "description": "The widget's datasets, which follow the table: {\"name\": \"table\"} or {\"name\": \"rows\"}; also inline values. Layers and concatenated views can name their own.",
          "anyOf": [
            {
              "type": "object",
              "required": [
                "name"
              ],
              "properties": {
                "name": {
                  "enum": [
                    "table",
                    "rows"
                  ]
                }
              }
            },
            {
              "type": "object",
              "required": [
                "values"
              ]
            },
            {
              "type": "object",
              "required": [
                "sequence"
              ]
            },
            {
              "type": "object",
              "required": [
                "sphere"
              ]
            }
          ]
        }
      }
    },
    "tableRecord": {
      "type": "object",
      "description": "A record of the table dataset: one per cell, row by row.",
      "properties": {
        "row": {
          "type": "string",
          "description": "The row's name."
        },
        "rowIndex": {
          "type": "integer",
          "minimum": 0,
          "description": "The row's position, from 0."
        },
        "column": {
          "type": "string",
          "description": "The column's label."
        },
        "columnIndex": {
          "type": "integer",
          "minimum": 0,
          "description": "The column's position, from 0."
        },
        "value": {
          "type": [
            "number",
            "null"
          ],
          "description": "The cell as a number: a JSON number or text that reads as one, such as \"14.3\"; else null."
        },
        "text": {
          "type": "string",
          "description": "The cell as text; empty for null."
        }
      }
    },
    "rowRecord": {
      "type": "object",
      "description": "A record of the rows dataset: one per row with a field per column label, a number where the cell reads as one, else its text (null for an empty cell). The fields row and rowIndex win over columns of these names; a column named __proto__ is left out.",
      "required": [
        "row",
        "rowIndex"
      ],
      "properties": {
        "row": {
          "type": "string",
          "description": "The row's name."
        },
        "rowIndex": {
          "type": "integer",
          "minimum": 0,
          "description": "The row's position, from 0."
        }
      },
      "additionalProperties": {
        "type": [
          "number",
          "string",
          "null"
        ]
      }
    }
  }
}
```

</details>

**Signals:**
- `table` (table): The shown table: the title and column names as `columns`, then a row per set with its name and cells. Null while the table is empty.

**Properties:**
- `sharedState`: The whole state: the data block merged over the defaults, with the table of a connected `data-from` source in place of the saved one. Setting it writes the data block (never the linked table).
- `dataLinked`: Whether the data comes from a connected widget (the `data-from` attribute).

**Events:**
- `focus`: A bubbling `focus` event when the frame is clicked.

**CSS parts:**
- `frame`: The bordered box around the tabs and the active panel.
- `chart`: The area that holds the chart.

**CSS properties:**
- `--ww-text-color`: Text color of the widget and of the chart labels and legend.
- `--ww-font-family`: Font of the widget and of the chart labels and legend.
- `--ww-theme-accent-1`: First chart palette color and the color of the active tab; `--ww-theme-accent-2` to `--ww-theme-accent-7` replace the next palette colors. Bar and line charts with `xAxisIndex` -2 and the scatter plot use the rows' own `color` instead.

**Methods:**
- `deleteSelection()`: Deletes the selected point or line of the scatter plot (the action of the Delete and Backspace keys). Returns false, declining the key, unless the plot holds the focus and a selection.
- `applyScatterChanges()`: Moves the edits made in the scatter plot into the data table; for learners only while `teacherOptions` allows `changeData` and `addRemoveData`.
- `configureChart()`: Opens the chart settings dialog with the options of the active tab; on a Vega-Lite tab, the editor of its spec; on a Map tab, the choice of its regions.
- `addVisualization()`: Adds a chart tab (a pie chart named "Chart n") and opens it.
- `removeVisualization(id)`: Removes the chart tab with this id; the last remaining chart tab is kept.
- `switchVisualization(id)`: Opens the chart tab with this id and loads its saved options.
- `changeVizType(id, newType)`: Changes the chart type of a tab and resets its options to the defaults of that type. A tab that becomes Vega-Lite keeps the spec it had, or gets one that draws the table as grouped bars; a tab that becomes a Map keeps its map settings, or shows the countries.
- `changeVizXAxis(id, xIdx)`: Sets what a tab puts on the x axis: -1 the row names, -2 the column names, 0 or more the values of that column. Clears the tab's series and category filters.
- `changeVizYColumns(id, columns)`: Limits a bar, line, pie or doughnut tab to the series with these names; an empty list shows all.
- `changeVizXCategories(id, categories)`: Limits a tab to these column names: the spokes of a radar chart, or the x labels when the tab puts the column names on the x axis (-2). An empty list shows all.
- `changeVizSpec(id, spec)`: Sets the Vega-Lite spec of a tab (a JSON object, see the data block's `spec`).
- `changeVizMap(id, patch)`: Changes the map settings of a tab (see the data block's `map`), such as `{"regions": "DE"}` or `{"column": "Population"}`; other settings stay.
- `addMapRegions(id)`: Adds a row for each region of a Map tab's region set that no row names yet, named in the widget's language and with empty cells; rows that name no region stay. Resolves when the rows are in.
- `changeVizScaleLabel(id, label)`: Sets the unit that a polar area chart appends to its outermost scale tick.
- `clearChartData()`: Removes all rows and columns of the table.
- `setScatterOption(key, value)`: Sets one option of the scatter plot in `chart.options`, such as `showCorrelation`, and redraws it at once.

**Editing config:** `label: Charts` · `importFormats: .csv, text/csv, .xlsx` · `exportFormats: text/csv, image/png`

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>Scatterplot Exercise: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-30781557-8e44-4326-b767-83990f0bd3fa" scatter-x="1" scatter-y="0"><script type="application/json" slot="data">{"teacherOptions":{"showOptions":true,"showData":true,"showLockedOptions":true,"changeData":true,"changeOptions":true,"addRemoveData":true},"regressionType":"Linear Regression","scatterLines":[],"visualizations":[{"id":"viz-1","name":"Chart 1","selectedType":"Bar"}],"activeVisualizationId":"viz-scatterplot-fixed","chart":{"selectedType":"Scatter plot","title":"Betriebszahlen","datasets":{"labels":["Umsatzsteigerung[%]","Kundenzuwachs[%]"],"sets":[{"name":"Datensatz 1","color":"#b87400","colors":[],"data":[17.84,11.11]},{"name":"Datensatz 2","color":"#b87400","colors":[],"data":[135.97,128.44]},{"name":"Datensatz 3","color":"#b87400","colors":[],"data":[31.59,48]},{"name":"Datensatz 4","color":"#b87400","colors":[],"data":[44.72,68.44]},{"name":"Datensatz 5","color":"#b87400","colors":[],"data":[73.47,80.44]},{"name":"Datensatz 6","color":"#b87400","colors":[],"data":[102.84,109.78]},{"name":"Datensatz 7","color":"#b87400","colors":[],"data":[108.47,149.33]},{"name":"Datensatz 8","color":"#b87400","colors":[],"data":[139.72,170.67]},{"name":"Datensatz 9","color":"#b87400","colors":[],"data":[139.72,192.44]},{"name":"Datensatz 10","color":"#b87400","colors":[],"data":[188.47,200]},{"name":"Datensatz 11","color":"#b87400","colors":[],"data":[57.22,92.44]}]},"options":{"showCorrelation":true,"showMean":true},"optionsLocked":{}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Mean and Median Exercise: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-30781557-8e44-4326-b767-83990f0bd3fa" scatter-x="0" scatter-y="2"><script type="application/json" slot="data">{"teacherOptions":{"showOptions":true,"showData":true,"showLockedOptions":true,"changeData":true,"changeOptions":true,"addRemoveData":true},"regressionType":"none","scatterLines":[],"visualizations":[{"id":"viz-1","name":"Chart 1","selectedType":"Bar"}],"activeVisualizationId":"viz-scatterplot-fixed","chart":{"selectedType":"Scatter plot","title":"Wurzelweglauf","datasets":{"labels":["Kilometer","Name","#"],"sets":[{"name":"Datensatz 1","color":"#7fe21b","colors":[],"data":[6,"Max",1]},{"name":"Datensatz 2","color":"#7fe21b","colors":[],"data":[8,"Julian",2]},{"name":"Datensatz 3","color":"#7fe21b","colors":[],"data":[8,"Jan",3]},{"name":"Datensatz 4","color":"#7fe21b","colors":[],"data":[8,"Lea-Marie",4]},{"name":"Datensatz 5","color":"#7fe21b","colors":[],"data":[6,"Laura",5]},{"name":"Datensatz 6","color":"#7fe21b","colors":[],"data":[12,"Tom",6]},{"name":"Datensatz 7","color":"#7fe21b","colors":[],"data":[12,"Florian",7]},{"name":"Datensatz 8","color":"#7fe21b","colors":[],"data":[8,"Hannah",8]},{"name":"Datensatz 9","color":"#7fe21b","colors":[],"data":[10,"Feben",9]},{"name":"Datensatz 10","color":"#7fe21b","colors":[],"data":[8,"Joshua",10]},{"name":"Datensatz 11","color":"#7fe21b","colors":[],"data":[6,"Robin",11]},{"name":"Datensatz 12","color":"#7fe21b","colors":[],"data":[8,"Niklas",12]},{"name":"Datensatz 13","color":"#7fe21b","colors":[],"data":[8,"Bernie",13]},{"name":"Datensatz 14","color":"#7fe21b","colors":[],"data":[14,"Silke",14]},{"name":"Datensatz 15","color":"#7fe21b","colors":[],"data":[8,"Michael",15]},{"name":"Datensatz 16","color":"#7fe21b","colors":[],"data":[10,"Doris",16]},{"name":"Datensatz 17","color":"#7fe21b","colors":[],"data":[10,"Silvia",17]},{"name":"Datensatz 18","color":"#7fe21b","colors":[],"data":[12,"Dirk",18]},{"name":"Datensatz 19","color":"#7fe21b","colors":[],"data":[12,"Nils",19]},{"name":"Datensatz 20","color":"#7fe21b","colors":[],"data":[4,"Lukas",20]},{"name":"Datensatz 21","color":"#7fe21b","colors":[],"data":[6,"Emma",21]},{"name":"Datensatz 22","color":"#7fe21b","colors":[],"data":[10,"Tom",22]},{"name":"Datensatz 23","color":"#7fe21b","colors":[],"data":[6,"Joah",23]},{"name":"Datensatz 24","color":"#7fe21b","colors":[],"data":[8,"Marc",24]},{"name":"Datensatz 25","color":"#7fe21b","colors":[],"data":[14,"Moesha",25]},{"name":"Datensatz 26","color":"#7fe21b","colors":[],"data":[16,"Sophie",26]},{"name":"Datensatz 27","color":"#7fe21b","colors":[],"data":[16,"Mea",27]},{"name":"Datensatz 28","color":"#7fe21b","colors":[],"data":[4,"Chrissi",28]},{"name":"Datensatz 29","color":"#7fe21b","colors":[],"data":[10,"Konstantin",29]},{"name":"Datensatz 30","color":"#7fe21b","colors":[],"data":[8,"Olaf",30]}]},"options":{"showMean":true},"optionsLocked":{}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Bar Line Chart: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-c22517bb-6e8c-4edc-ad95-dafe0ad85425" scatter-x="0" scatter-y="1" showchart=""><script type="application/json" slot="data">{"visualizations":[{"id":"viz-1","name":"Bar Chart","selectedType":"Bar"},{"id":"viz-1783345654724","name":"Line Chart","selectedType":"Line"}],"activeVisualizationId":"viz-1","chart":{"title":"Rainy Days in Aachen","datasets":{"labels":["Rain Days","Avg High Temp","Avg Low Temp"],"sets":[{"name":"Jan","color":"#673ab7","colors":[],"data":[21,5,0]},{"name":"Feb","color":"#607d8b","colors":[],"data":[19,6,1]},{"name":"Mar","color":"#ff9800","colors":[],"data":[18,11,3]},{"name":"Apr","color":"#03a9f4","colors":[],"data":[14,15,5]},{"name":"May","color":"#ff9800","colors":[],"data":[17,19,9]},{"name":"Jun","color":"#9c27b0","colors":[],"data":[15,22,12]},{"name":"Jul","color":"#4caf50","colors":[],"data":[16,22,13]},{"name":"Aug","color":"#9e9e9e","colors":[],"data":[15,23,13]},{"name":"Sep","color":"#2196f3","colors":[],"data":[14,19,10]},{"name":"Oct","color":"#ffc107","colors":[],"data":[15,15,7]},{"name":"Nov","color":"#e91e63","colors":[],"data":[18,9,4]},{"name":"Dec","color":"#009688","colors":[],"data":[19,6,2]}]}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Pie Doughnut Chart: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-c22517bb-6e8c-4edc-ad95-dafe0ad85425" scatter-x="0" scatter-y="1" showchart=""><script type="application/json" slot="data">{"visualizations":[{"id":"viz-1","name":"Pie Chart","selectedType":"Pie"},{"id":"viz-1783344379875","name":"Doughnut Chart","selectedType":"Doughnut","xAxisIndex":-2,"yColumns":["apple","blueberry","kiwi"]}],"activeVisualizationId":"viz-1","chart":{"title":"fruit ","datasets":{"labels":["quantity","price","deal"],"sets":[{"name":"apple ","color":"#f44336","colors":[],"data":[4,1,"2 for 1"]},{"name":"banana","color":"#ffeb3b","colors":[],"data":[6,2,"30% off"]},{"name":"blueberry","color":"#3f51b5","colors":[],"data":[3,5,"buy 2 and get a banana for free"]},{"name":"kiwi","color":"#795548","colors":[],"data":[4,3,null]},{"name":"strawberries","color":"#e91e63","colors":[],"data":[3,1,null]},{"name":"lime","color":"#4caf50","colors":[],"data":[4,4.5,null]}]}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Polar Area Chart: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-c22517bb-6e8c-4edc-ad95-dafe0ad85425" scatter-x="0" scatter-y="1" showchart=""><script type="application/json" slot="data">{"visualizations":[{"id":"viz-1","name":"Polar Chart","selectedType":"Polar Area","xAxisIndex":0}],"activeVisualizationId":"viz-1","chart":{"title":"Coffee Shop","datasets":{"labels":["Orders","Price (€)"],"sets":[{"name":"Americano","color":"#673ab7","colors":[],"data":[21,2.1]},{"name":"Flat White","color":"#607d8b","colors":[],"data":[19,3.7]},{"name":"Espresso","color":"#ff9800","colors":[],"data":[18,1.7]},{"name":"Cappuccino","color":"#03a9f4","colors":[],"data":[14,3.9]},{"name":"Latte Macchiato","color":"#ff9800","colors":[],"data":[17,4.1]}]}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Radar Chart: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-c22517bb-6e8c-4edc-ad95-dafe0ad85425" scatter-x="0" scatter-y="1" showchart=""><script type="application/json" slot="data">{"visualizations":[{"id":"viz-1","name":"Radar Chart","selectedType":"Radar"}],"activeVisualizationId":"viz-1","chart":{"title":"Job Application","datasets":{"labels":["Python","JavaScript","Databases","UI/UX Design","Problem Solving"],"sets":[{"name":"Alice","color":"#673ab7","colors":[],"data":[9,4,5,2,4]},{"name":"Bob","color":"#607d8b","colors":[],"data":[4,7,8,6,9]},{"name":"Carol","color":"#ff9800","colors":[],"data":[8,5,7,7,8]}]}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Sunscreen Exercise: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart id="ww-c22517bb-6e8c-4edc-ad95-dafe0ad85425" scatter-x="2" scatter-y="1" showchart=""><script type="application/json" slot="data">{"teacherOptions":{"showOptions":true,"showData":true,"showLockedOptions":true,"changeData":true,"changeOptions":true,"addRemoveData":true},"regressionType":"Linear Regression","scatterLines":[],"visualizations":[{"id":"viz-1","name":"Chart 1","selectedType":"Pie","yColumns":["Income (€m)","Revenue (€m)"]}],"activeVisualizationId":"viz-scatterplot-fixed","chart":{"selectedType":"Scatter plot","title":"Monthly Sales","datasets":{"labels":["Income (€m)","Revenue (€m)","Units"],"sets":[{"name":"Jan","color":"#e91e63","colors":[],"data":[0.4,3.8,7600]},{"name":"Feb","color":"#9c27b0","colors":[],"data":[0.5,3.9,8400]},{"name":"Mar","color":"#3f51b5","colors":[],"data":[0.7,6.1,11000]},{"name":"Apr","color":"#03a9f4","colors":[],"data":[1.2,5.2,16000]},{"name":"May","color":"#009688","colors":[],"data":[1.9,7.2,23000]},{"name":"Jun","color":"#ffeb3b","colors":[],"data":[2.8,9.4,30400]},{"name":"Jul","color":"#ff9800","colors":[],"data":[3.3,12.6,44000]},{"name":"Aug","color":"#795548","colors":[],"data":[2.9,15.2,31600]},{"name":"Sep","color":"#607d8b","colors":[],"data":[1.6,10.5,18800]},{"name":"Oct","color":"#ffc107","colors":[],"data":[0.9,13.9,12400]},{"name":"Nov","color":"#4caf50","colors":[],"data":[0.6,4.5,9000]},{"name":"Dec","color":"#9e9e9e","colors":[],"data":[0.5,4,8100]}]},"options":{"snapToGrid":true},"optionsLocked":{}}}</script></webwriter-chart>
```

</details>

<details>
<summary>Climate Diagram with Vega-Lite: <code>&lt;webwriter-chart&gt;</code></summary>

```html
<webwriter-chart showchart=""><script type="application/json" slot="data">{"visualizations":[{"id":"viz-1","name":"Climate diagram","selectedType":"Vega-Lite","spec":{"width":"container","height":300,"data":{"name":"table"},"encoding":{"x":{"field":"column","type":"nominal","sort":{"field":"columnIndex","op":"min"},"title":null}},"layer":[{"transform":[{"filter":{"field":"rowIndex","oneOf":[0]}}],"mark":"bar","encoding":{"y":{"field":"value","type":"quantitative","title":null},"color":{"field":"row","type":"nominal","sort":{"field":"rowIndex","op":"min"},"scale":{"range":["#4c78a8","#e45756"]},"title":null}}},{"transform":[{"filter":{"field":"rowIndex","oneOf":[1]}}],"mark":{"type":"line","point":true},"encoding":{"y":{"field":"value","type":"quantitative","title":null,"axis":{"orient":"right"}},"color":{"field":"row","type":"nominal","sort":{"field":"rowIndex","op":"min"},"scale":{"range":["#4c78a8","#e45756"]},"title":null}}}],"resolve":{"scale":{"y":"independent"}}}},{"id":"viz-2","name":"Rainy and dry days","selectedType":"Vega-Lite","spec":{"width":"container","height":300,"data":{"name":"table"},"transform":[{"filter":{"field":"rowIndex","oneOf":[2,3]}}],"mark":"bar","encoding":{"x":{"field":"column","type":"nominal","sort":{"field":"columnIndex","op":"min"},"title":null},"y":{"field":"value","type":"quantitative","stack":"zero","title":null},"color":{"field":"row","type":"nominal","sort":{"field":"rowIndex","op":"min"},"scale":{"range":["#72b7b2","#eeca3b"]},"title":null},"order":{"field":"rowIndex"}}}}],"activeVisualizationId":"viz-1","chart":{"title":"Climate in Aachen","datasets":{"labels":["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],"sets":[{"name":"Precipitation (mm)","color":"#4c78a8","colors":[],"data":[72,63,64,50,64,72,78,77,65,68,69,80]},{"name":"Temperature (°C)","color":"#e45756","colors":[],"data":[3,3.6,6.6,9.9,13.6,16.4,18.4,18,14.8,10.9,6.6,3.8]},{"name":"Rainy days","color":"#72b7b2","colors":[],"data":[21,19,18,14,17,15,16,15,14,15,18,19]},{"name":"Dry days","color":"#eeca3b","colors":[],"data":[10,9,13,16,14,15,15,16,16,16,12,12]}]}}}</script></webwriter-chart>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: Scatterplot Exercise (`@webwriter/chart/snippets/scatterplot-exercise.html`), Mean and Median Exercise (`@webwriter/chart/snippets/mean-median-exercise.html`), Bar Line Chart (`@webwriter/chart/snippets/bar+line-chart.html`), Pie Doughnut Chart (`@webwriter/chart/snippets/pie+doughnut-chart.html`), Polar Area Chart (`@webwriter/chart/snippets/polar-area-chart.html`), Radar Chart (`@webwriter/chart/snippets/radar-chart.html`), Sunscreen Exercise (`@webwriter/chart/snippets/sunscreen-exercise.html`), Climate Diagram with Vega-Lite (`@webwriter/chart/snippets/vega-lite-chart.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@1.16.0*
