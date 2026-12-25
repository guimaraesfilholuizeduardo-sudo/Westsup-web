"""Abre com o openpyxl todas as planilhas que exemplos_excel.mjs baixou. Uso: exemplos_excel_conferir.py PASTA"""
import glob, os, sys, openpyxl
for f in sorted(glob.glob(f"{sys.argv[1]}/*.xlsx")):
    wb = openpyxl.load_workbook(f)
    partes = []
    for ws in wb:
        assert ws.max_row > 1, f
        for linha in ws.iter_rows():
            for c in linha:
                assert c.data_type not in ("f", "e") and "undefined" not in str(c.value) and "NaN" not in str(c.value), (f, c.coordinate, c.value)
        partes.append(f"{ws.title} {ws.max_row}x{ws.max_column}" + (f" fotos {len(ws._images)}" if ws._images else ""))
    print("ok ", os.path.basename(f), " | ".join(partes))
