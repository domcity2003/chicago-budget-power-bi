"""Extract and reconcile Chicago FY2025 General Fund Schedule A-2."""

import argparse
import csv
import re
from pathlib import Path

import pdfplumber


AMOUNT = r"(?:\(?\d[\d,]*\)?|[—–�-])"
VALUES = re.compile(rf"^(.*?)\s*\.{{2,}}\s*\$?\s*({AMOUNT})\s+\$?\s*({AMOUNT})\s+\$?\s*({AMOUNT})$")
ITEM = re.compile(r"^(\d{4}\.\w{4})-\s*(.+)$")
UNIT = re.compile(r"^(.*?)\s*-\s*(\d{2})\s*-$")
FIELDS = (
    "Fiscal Year", "Fund", "Function", "Department Code", "Department", "Reporting Unit",
    "Line Item Code", "Line Item", "Original Budget", "Final Budget", "Actual", "Source Page",
)


def amount(token):
    if token in {"—", "–", "�", "-"}:
        return 0
    return int(token.replace(",", "").replace("(", "-").replace(")", ""))


def extract(pdf_path):
    rows = []
    subtotals = []
    unit_rows = []
    pending = ""
    function = department = unit = department_code = ""
    with pdfplumber.open(pdf_path) as audit:
        for page_number in range(137, 154):
            lines = audit.pages[page_number - 1].extract_text().splitlines()
            if not lines[0].startswith("Schedule A-2") or lines[-1] != str(page_number):
                raise ValueError(f"Unexpected source at PDF page {page_number}")
            for line in lines[7:-1]:
                if line.endswith((" - Continued", " - Concluded")):
                    continue
                if line in {"GENERAL GOVERNMENT", "HEALTH", "PUBLIC SAFETY"}:
                    function = line.title()
                    continue
                if line in {"DEPARTMENT OF STREETS AND SANITATION", "CHICAGO DEPARTMENT OF TRANSPORTATION"}:
                    function = "Streets and Sanitation" if "SANITATION" in line else "Transportation"
                    continue
                if line == "CITY COUNCIL COMMITTEES":
                    continue
                if department_code == "27" and line in {
                    "City Comptroller", "Accounting and Financial Reporting",
                    "Financial Strategy and Operations", "Revenue Services and Operations",
                }:
                    unit = line
                    continue

                combined = f"{pending} {line}".strip()
                unit_match = UNIT.fullmatch(combined)
                value_match = VALUES.fullmatch(combined)
                if unit_match:
                    unit, department_code = unit_match.groups()
                    department = {
                        "15": "CITY COUNCIL",
                        "38": "DEPARTMENT OF FLEET AND FACILITY MANAGEMENT",
                        "81": "DEPARTMENT OF STREETS AND SANITATION",
                        "84": "CHICAGO DEPARTMENT OF TRANSPORTATION",
                    }.get(department_code, unit)
                    pending = ""
                    continue
                if not value_match:
                    pending = combined
                    continue

                pending = ""
                label, *tokens = value_match.groups()
                amounts = tuple(map(amount, tokens))
                if label == "Total":
                    reconcile(unit_rows, amounts, f"{unit}, page {page_number}")
                    unit_rows.clear()
                    continue
                if label.startswith("TOTAL "):
                    subtotals.append((label, amounts))
                    continue
                item_match = ITEM.fullmatch(label)
                if not item_match or not all((function, department, unit, department_code)):
                    raise ValueError(f"Unexpected detail on page {page_number}: {label}")
                item_code, item_name = item_match.groups()
                rows.append((2025, "General Fund", function, department_code, department.title(), unit.title(),
                             item_code, item_name, *amounts, page_number))
                unit_rows.append(amounts)

            if pending:
                raise ValueError(f"Unexpected trailing text on page {page_number}: {pending}")

    if unit_rows:
        raise ValueError("Unreconciled reporting unit at end of schedule")
    for label, expected in subtotals:
        section = label.removeprefix("TOTAL ")
        if section == "CITY COUNCIL COMMITTEES":
            section = "CITY COUNCIL"
        section_rows = [row for row in rows if section in {row[1].upper(), row[2].upper(), row[4].upper()}]
        reconcile([row[8:11] for row in section_rows], expected, label)
    return rows


def reconcile(rows, expected, label):
    totals = tuple(map(sum, zip(*rows)))
    if totals != expected:
        raise ValueError(f"{label}: extracted {totals}, source {expected}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("chicago-fy2025-general-fund.csv"))
    args = parser.parse_args()
    rows = extract(args.pdf)
    with args.output.open("w", newline="", encoding="utf-8-sig") as output:
        writer = csv.writer(output)
        writer.writerow(FIELDS)
        writer.writerows(rows)
    print(f"Wrote {len(rows)} reconciled line items to {args.output}")


if __name__ == "__main__":
    main()
