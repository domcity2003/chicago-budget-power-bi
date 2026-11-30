import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const root = dirname(fileURLToPath(import.meta.url));
const model = 'Chicago Budget.SemanticModel';
const report = 'Chicago Budget.Report/definition';
const fabric = 'https://developer.microsoft.com/json-schemas/fabric';
const table = 'Budget Lines';

function write(path, content) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n');
}

const csv = readFileSync(join(root, 'chicago-fy2025-general-fund.csv'));
const snapshot = deflateRawSync(csv).toString('base64');
const columns = [
  ['Fiscal Year', 'int64'], ['Fund', 'string'], ['Function', 'string'],
  ['Department Code', 'string'], ['Department', 'string'], ['Reporting Unit', 'string'],
  ['Line Item Code', 'string'], ['Line Item', 'string'], ['Original Budget', 'int64'],
  ['Final Budget', 'int64'], ['Actual', 'int64'], ['Source Page', 'int64'],
];
const measures = [
  ['Final Budget USD', "SUM('Budget Lines'[Final Budget])", '$#,0;($#,0);$0'],
  ['Actual USD', "SUM('Budget Lines'[Actual])", '$#,0;($#,0);$0'],
  ['Variance USD', '[Actual USD] - [Final Budget USD]', '+$#,0;−$#,0;$0'],
  ['Variance %', 'DIVIDE([Variance USD], [Final Budget USD])', '+0.0%;−0.0%;0.0%'],
];

write(`${model}/definition.pbism`, {
  $schema: `${fabric}/item/semanticModel/definitionProperties/1.0.0/schema.json`,
  version: '4.2',
});
write(`${model}/definition/database.tmdl`, 'database\n\tcompatibilityLevel: 1604\n');
write(`${model}/definition/model.tmdl`, [
  'model Model', '\tculture: en-US', '\tdefaultPowerBIDataSourceVersion: powerBI_V3',
  '\tsourceQueryCulture: en-US', '', `ref table '${table}'`, '',
].join('\n'));

const queryTypes = columns.map(([name, type]) => `{"${name}", ${type === 'int64' ? 'Int64.Type' : 'type text'}}`);
write(`${model}/definition/tables/${table}.tmdl`, [
  `table '${table}'`, '',
  ...measures.flatMap(([name, formula, format]) => [
    `\tmeasure '${name}' = ${formula}`, `\t\tformatString: "${format}"`, '',
  ]),
  ...columns.flatMap(([name, type]) => [
    `\tcolumn '${name}'`, `\t\tdataType: ${type}`, '\t\tsummarizeBy: none',
    `\t\tsourceColumn: ${name}`, '',
  ]),
  `\tpartition '${table}' = m`,
  '\t\tmode: import',
  '\t\tsource =',
  '\t\t\t\tlet',
  `\t\t\t\t    Snapshot = Binary.Decompress(Binary.FromText("${snapshot}", BinaryEncoding.Base64), Compression.Deflate),`,
  '\t\t\t\t    Rows = Csv.Document(Snapshot, [Delimiter=",", Columns=12, Encoding=65001, QuoteStyle=QuoteStyle.Csv]),',
  '\t\t\t\t    Headers = Table.PromoteHeaders(Rows, [PromoteAllScalars=true]),',
  `\t\t\t\t    Typed = Table.TransformColumnTypes(Headers, {${queryTypes.join(', ')}}, "en-US")`,
  '\t\t\t\tin',
  '\t\t\t\t    Typed',
  '',
].join('\n'));

const pageIndex = JSON.parse(readFileSync(join(root, report, 'pages/pages.json'), 'utf8'));
const overview = pageIndex.pageOrder[0];
const details = '1829a80cb3d1432a8bba';
pageIndex.pageOrder = [overview, details];
pageIndex.activePageName = overview;
write(`${report}/pages/pages.json`, pageIndex);
write(`${report}/pages/${details}/page.json`, {
  $schema: `${fabric}/item/report/definition/page/2.1.0/schema.json`,
  name: details, displayName: 'Line items', displayOption: 'FitToPage', height: 720, width: 1280,
});

const literal = Value => ({ expr: { Literal: { Value } } });
const string = value => literal(`'${value.replaceAll("'", "''")}'`);
const color = value => ({ solid: { color: string(value) } });
const format = properties => [{ properties }];
const heading = text => format({ show: literal('true'), text: string(text), fontSize: literal('13D') });

function projection(Property, kind = 'Column', displayName = Property) {
  return {
    field: { [kind]: { Expression: { SourceRef: { Entity: table } }, Property } },
    queryRef: `${table}.${Property}`,
    nativeQueryRef: Property,
    displayName,
  };
}

function visual(page, order, bounds, visualType, roles, options = {}) {
  const [x, y, width, height] = bounds;
  const name = (page.slice(0, 16) + order.toString(16).padStart(4, '0'));
  const query = roles && {
    queryState: Object.fromEntries(Object.entries(roles).map(([key, projections]) => [key, { projections }])),
    ...options.query,
  };
  write(`${report}/pages/${page}/visuals/${name}/visual.json`, {
    $schema: `${fabric}/item/report/definition/visualContainer/2.9.0/schema.json`,
    name,
    position: { x, y, width, height, z: order * 1000, tabOrder: order * 1000 },
    visual: {
      visualType, query: query || undefined, objects: options.objects,
      visualContainerObjects: options.title ? { title: heading(options.title) } : undefined,
      drillFilterOtherVisuals: true,
    },
  });
}

function textBox(page, order, bounds, text, fontSize, color, fontWeight) {
  visual(page, order, bounds, 'textbox', null, {
    objects: formatText(text, { fontFamily: 'Segoe UI', fontSize: `${fontSize}pt`, color, fontWeight }),
  });
}

function formatText(value, textStyle) {
  return { general: format({ paragraphs: [{ textRuns: [{ value, textStyle }] }] }) };
}

function slicer(page, order, bounds, column) {
  visual(page, order, bounds, 'slicer', { Values: [projection(column)] }, {
    objects: { data: format({ mode: string('Dropdown') }) },
  });
}

const money = (name, label) => projection(name, 'Measure', label);
const budget = money('Final Budget USD', 'Final budget');
const actual = money('Actual USD', 'Actuals');
const variance = money('Variance USD', 'Variance');
const percent = money('Variance %', 'Variance %');
const orderBy = (field, direction) => ({ sortDefinition: { sort: [{ field, direction }] } });
const department = projection('Department');
const overviewColumns = [department, budget, actual, variance, percent];
const detailColumns = [
  department, projection('Reporting Unit'), projection('Line Item'),
  budget, actual, variance, projection('Source Page', 'Column', 'Audit page'),
];

function tableWidths(fields, widths) {
  return {
    columnHeaders: format({ autoSizeColumnWidth: literal('false'), columnAdjustment: string('fixedWidth') }),
    columnWidth: fields.map(({ queryRef }, index) => ({
      properties: { value: literal(`${widths[index]}D`) },
      selector: { metadata: queryRef },
    })),
  };
}

textBox(overview, 1, [24, 8, 920, 62], 'Chicago General Fund | FY2025', 29, '#163552', 'bold');
textBox(overview, 2, [24, 70, 915, 38], 'Actuals include encumbrances. Positive variance means spending exceeded final budget.', 12, '#476275');
slicer(overview, 3, [956, 22, 300, 82], 'Function');
visual(overview, 4, [24, 114, 1232, 122], 'cardVisual', { Data: [budget, actual, variance, percent] }, {
  objects: {
    value: [{ properties: { labelDisplayUnits: literal('1D') }, selector: { id: 'default' } }],
  },
});
visual(overview, 5, [24, 250, 500, 403], 'clusteredBarChart', {
  Category: [{ ...projection('Function'), active: true }], Y: [variance],
}, {
  title: 'Variance by function',
  query: orderBy(variance.field, 'Descending'),
  objects: { dataPoint: format({ defaultColor: color('#157A7C') }) },
});
visual(overview, 6, [540, 250, 716, 403], 'tableEx', {
  Values: overviewColumns,
}, {
  title: 'Department variance | largest overruns first',
  query: orderBy(variance.field, 'Descending'),
  objects: tableWidths(overviewColumns, [225, 119, 119, 112, 80]),
});
textBox(overview, 7, [24, 663, 1232, 36], 'Source  City of Chicago FY2025 Annual Comprehensive Financial Report · Schedule A-2', 10, '#476275');

textBox(details, 1, [24, 8, 930, 62], 'Department line items | FY2025', 29, '#163552', 'bold');
textBox(details, 2, [24, 70, 910, 38], 'Select a department to see its budget and spending by line item. Use the audit page to check the source.', 12, '#476275');
slicer(details, 3, [956, 22, 300, 82], 'Department');
visual(details, 4, [24, 117, 1232, 537], 'tableEx', {
  Values: detailColumns,
}, {
  query: orderBy(variance.field, 'Descending'),
  objects: tableWidths(detailColumns, [230, 270, 250, 120, 120, 115, 78]),
});
textBox(details, 5, [24, 663, 1232, 36], 'Source  City of Chicago FY2025 Annual Comprehensive Financial Report · Schedule A-2', 10, '#476275');
