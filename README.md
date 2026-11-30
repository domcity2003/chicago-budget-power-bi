# Chicago FY2025 General Fund budget variance

**Chicago finished FY2025 $199.2 million under its General Fund budget.** Police and Fire still came in $162.6 million and $62.4 million over budget, respectively.

[Open the Power BI project](Chicago%20Budget.pbip) · [Setup](#open-the-report) · [Source data](chicago-fy2025-general-fund.csv)

![Power BI General Fund overview showing Chicago's $5.889 billion final budget, $5.690 billion actual expenditures, and department budget variances.](previews/FY2025%20General%20Fund.png)

*General Fund overview. Filter by function to compare budget and actuals across departments.*

### Trace a variance to the audit

![Power BI line-item table showing that Chicago Police personnel services were $120.3 million over budget, with audit page 148 beside the entry.](previews/Line%20items.png)

*Line items. Select a department, then use the audit page number to verify the source entry.*

## Open the report

Clone the repo or download and extract its ZIP. Open **Chicago Budget.pbip** in Power BI Desktop on Windows. If the model opens without cached data, select **Refresh now** and save the project. The embedded data can refresh offline.

## Data and calculations

The project covers 395 expenditure lines across 36 departments. It uses the General Fund schedule on printed pages 137–153 of the [City of Chicago FY2025 Annual Comprehensive Financial Report](https://files.illinoiscomptroller.gov/LocGovAudits/FY2025/01662030/25Audit01662030_01.pdf). Budgetary actuals include encumbrances. The extraction excludes subtotal rows and reconciles line items to the reporting-unit and section totals in the audit.

- **Variance** is budgetary actuals minus final budget. A positive value indicates spending above budget.
- **Variance %** divides variance by final budget and returns blank when the budget is zero.
- **Fiscal year** is a single annual snapshot, with no monthly series.

The CSV is the readable source snapshot. To regenerate the Power BI definitions from that snapshot, run `node build-report.mjs` in this folder and refresh the model in Power BI Desktop.

The model and CSV contain transcribed line descriptions, account codes and public budget figures. The previews show the project's own Power BI report. Follow the source link for the original audit PDF.
