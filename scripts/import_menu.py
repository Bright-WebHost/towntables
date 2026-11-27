"""Usage: python scripts/import_menu.py PATH_TO_EXCEL (requires openpyxl)."""
import json
import sys
from pathlib import Path
from openpyxl import load_workbook

root = Path(__file__).resolve().parents[1]
sheet = load_workbook(sys.argv[1], read_only=True, data_only=True)["Menu"]
menu = []
for row in sheet.values:
    serial, category, name, notes, *amounts = row
    if not isinstance(serial, int):
        continue
    prices = {label: value for label, value in zip(("Regular", "Quarter", "Half", "Full"), amounts) if value is not None}
    assert name and category and prices and all(isinstance(v, int) and v > 0 for v in prices.values()), row
    menu.append(dict(id=serial, category=category, name=name, notes=notes or "", prices=prices, available=True))
assert menu and len({item["id"] for item in menu}) == len(menu)
(root / "data").mkdir(exist_ok=True)
(root / "data/menu.json").write_text(json.dumps(menu, ensure_ascii=False, indent=2), encoding="utf-8")
seed = json.dumps(menu, ensure_ascii=False).replace("'", "''")
(root / "supabase").mkdir(exist_ok=True)
(root / "supabase/02_menu.sql").write_text("insert into public.menu select * from jsonb_populate_recordset(null::public.menu, '" + seed + "'::jsonb) on conflict (id) do nothing;\n", encoding="utf-8")
print(f"{len(menu)} dishes, {len(set(item['category'] for item in menu))} categories")
