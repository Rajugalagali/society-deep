#!/usr/bin/env python3
import csv
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def col_row(ref):
    match = re.match(r"([A-Z]+)(\d+)", ref or "")
    if not match:
        return None
    col = 0
    for ch in match.group(1):
        col = col * 26 + (ord(ch) - 64)
    return col - 1, int(match.group(2)) - 1


def shared_strings(archive):
    if "xl/sharedStrings.xml" not in archive.namelist():
        return []
    root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
    values = []
    for item in root.findall("m:si", NS):
        values.append("".join(node.text or "" for node in item.findall(".//m:t", NS)))
    return values


def sheet_path(archive):
    names = [name for name in archive.namelist() if name.startswith("xl/worksheets/sheet") and name.endswith(".xml")]
    return names[0] if names else None


def cell_value(cell, strings):
    kind = cell.get("t")
    inline = cell.find("m:is", NS)
    if kind == "inlineStr" and inline is not None:
        return "".join(node.text or "" for node in inline.findall(".//m:t", NS))
    value = cell.find("m:v", NS)
    if value is None or value.text is None:
        return ""
    if kind == "s":
        try:
            return strings[int(value.text)]
        except (ValueError, IndexError):
            return value.text
    return value.text


def main():
    archive = zipfile.ZipFile(sys.argv[1])
    path = sheet_path(archive)
    if not path:
        sys.exit(2)
    strings = shared_strings(archive)
    root = ET.fromstring(archive.read(path))
    rows = {}
    max_col = 0
    for cell in root.findall(".//m:c", NS):
        pos = col_row(cell.get("r"))
        if not pos:
            continue
        col, row = pos
        max_col = max(max_col, col)
        rows.setdefault(row, {})[col] = cell_value(cell, strings)
    writer = csv.writer(sys.stdout)
    if not rows:
        return
    for index in range(max(rows) + 1):
        writer.writerow([rows.get(index, {}).get(col, "") for col in range(max_col + 1)])


if __name__ == "__main__":
    main()
