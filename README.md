# Chicago FY2025 General Fund budget variance

Chicago recorded $5.690 billion in FY2025 General Fund budgetary expenditures against a $5.889 billion final budget, $199.2 million below budget (3.4%). Police exceeded its budget by $162.6 million and Fire by $62.4 million.

Open **Chicago Budget.pbip** with Power BI Desktop. The overview filters totals and the department table by function. The **Line items** page filters by department and shows the page number in the audit for each entry. If the model opens without cached data, select **Refresh now** and save the project. The dataset is embedded in the project, so refresh requires no network connection.

[General Fund overview preview](previews/FY2025%20General%20Fund.png) · [Line-item preview](previews/Line%20items.png)

## Data and calculations

The project covers 395 expenditure lines across 36 departments. It uses the General Fund schedule on printed pages 137–153 of the [City of Chicago FY2025 Annual Comprehensive Financial Report](https://files.illinoiscomptroller.gov/LocGovAudits/FY2025/01662030/25Audit01662030_01.pdf). Budgetary actuals include encumbrances. The extraction excludes subtotal rows and reconciles line items to the reporting-unit and section totals in the audit.

- **Variance** is budgetary actuals minus final budget. A positive value indicates spending above budget.
- **Variance %** divides variance by final budget and returns blank when the budget is zero.
- **Fiscal year** is a single annual snapshot, with no monthly series.

The CSV is the readable source snapshot. To regenerate the Power BI definitions from that snapshot, run `node build-report.mjs` in this folder and refresh the model in Power BI Desktop.

The model and CSV contain transcribed line descriptions, account codes and public budget figures. The previews show the project's own Power BI report. Follow the source link for the original audit PDF.
