"""Planilhas de teste da subaba "Planilha do Excel" (Concat de Descrições) e a conferência do que ela devolveu.
Uso: aba02_excel_gerar.py PASTA            -> cria as entradas
     aba02_excel_gerar.py --conferir PASTA -> compara PASTA/saida/* com as entradas (nada do original pode mudar)"""
import datetime, io, os, subprocess, sys
import openpyxl
from openpyxl.drawing.image import Image as Foto
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.table import Table
from PIL import Image

SUJAS = ["• Estrutura em madeira  maciça.\n•\tNão molhar. Limpar com pano seco", "✓ Pés em metal ;\n✓ Assento “macio” .", None, " - Já certa;<br> - Sem mudança.", "Soma & <b>negrito</b>; 50% algodão"]
PRONTAS = [" - Estrutura em madeira maciça;<br> - Não molhar;<br> - Limpar com pano seco.", ' - Pés em metal;<br> - Assento "macio".', None, " - Já certa;<br> - Sem mudança."]


def gerar(p):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Produtos & cia"
    ws.merge_cells("A1:G1")
    ws["A1"] = "Cadastro da semana"
    ws["A1"].font = Font(bold=True, size=16, color="FF0000")
    ws.append([])
    ws.append(["Código", "EAN", "Entrada", "Desconto", "Descrição", "Cor", "Dobro"])
    for c in ws[3]:
        c.fill = PatternFill("solid", fgColor="FFFF00")
    for i, d in enumerate(SUJAS):
        l = 4 + i
        ws.append([42 + i, 7891234567890 + i, datetime.date(2026, 8, 3 + i), 0.125, d, ["Azul", " Verde ", "Preto", None, "Lilás"][i], f"=A{l}*2"])
        ws.cell(l, 1).number_format = "000000"
        ws.cell(l, 2).number_format = "0"
        ws.cell(l, 3).number_format = "DD/MM/YYYY"
        ws.cell(l, 4).number_format = "0.0%"
        ws.cell(l, 5).alignment = Alignment(wrap_text=True, vertical="top")
    ws.column_dimensions["E"].width = 50
    b = io.BytesIO(); Image.new("RGB", (40, 40), "red").save(b, "PNG"); b.seek(0)
    ws.add_image(Foto(b), "J2")
    ws.freeze_panes = "A4"
    ws.add_table(Table(displayName="Itens", ref="A3:G8"))
    outra = wb.create_sheet("Notas"); outra["B2"] = "não mexer"; outra["C2"] = "=1+1"
    wb.create_sheet("Vazia")
    wb.save(f"{p}/completa.xlsx")
    # o mesmo arquivo gravado pelo LibreOffice (outro jeito de escrever o xlsx)
    subprocess.run(["soffice", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", f"{p}/lo", f"{p}/completa.xlsx"], check=True, capture_output=True)
    os.replace(f"{p}/lo/completa.xlsx", f"{p}/libreoffice.xlsx")
    subprocess.run(["soffice", "--headless", "--convert-to", "xls", "--outdir", p, f"{p}/completa.xlsx"], check=True, capture_output=True)
    os.replace(f"{p}/completa.xls", f"{p}/antiga.xls")
    wb = openpyxl.Workbook(); ws = wb.active           # sem título, só textos
    for d in SUJAS:
        ws.append([d])
    wb.save(f"{p}/sem_titulo.xlsx")
    with open(f"{p}/lista.csv", "wb") as f:            # csv do Excel brasileiro: ponto e vírgula e Windows-1252
        f.write('Código;Descrição;Cor\r\n00123;"• Peça única; frágil\r\n• Cor ""viva""";Azul\r\n00124;Não molhar.;\r\n'.encode("cp1252"))
    wb = openpyxl.Workbook(); ws = wb.active; ws.append(["SKU", "Descrição"])
    for i in range(5000):
        ws.append([f"A-{i}", SUJAS[i % 2]])
    wb.save(f"{p}/grande.xlsx")


def conferir(p):
    for nome in ("completa", "libreoffice"):
        a, b = (openpyxl.load_workbook(f) for f in (f"{p}/{nome}.xlsx", f"{p}/saida/{nome}_pronta.xlsx"))
        assert a.sheetnames == b.sheetnames
        for ws in a:
            for linha in ws.iter_rows():
                for c in linha:
                    d = b[ws.title][c.coordinate]
                    if ws.title.startswith("Prod") and c.column == 8:
                        continue
                    assert (c.value, c.number_format, c.font.b, c.fill.fgColor.rgb) == (d.value, d.number_format, d.font.b, d.fill.fgColor.rgb), (nome, c.coordinate, c.value, d.value)
        x, o = b[a.sheetnames[0]], a[a.sheetnames[0]]
        assert x["H3"].value == "Descrição pronta" and x["H3"].fill.fgColor.rgb == o["E3"].fill.fgColor.rgb
        for i, t in enumerate(PRONTAS):
            assert x.cell(4 + i, 8).value == t, (nome, i, x.cell(4 + i, 8).value)
        assert x["H4"].alignment.wrap_text and x["H4"].data_type != "f"
        assert len(x._images) == len(o._images) == 1 and x.freeze_panes == "A4" and len(x.tables) == len(o.tables)
        assert x.column_dimensions["H"].width >= 50
        subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", f"{p}/saida", f"{p}/saida/{nome}_pronta.xlsx"], check=True, capture_output=True)
        print("ok ", nome)
    x = openpyxl.load_workbook(f"{p}/saida/sem_titulo_pronta.xlsx").active
    assert [x.cell(i + 1, 2).value for i in range(4)] == PRONTAS, [c.value for c in x["B"]]
    x = openpyxl.load_workbook(f"{p}/saida/lista_pronta.xlsx").active
    assert x["A2"].value == "00123" and x["D1"].value == "Descrição pronta" and x["D2"].value == ' - Peça única;<br> - Frágil;<br> - Cor "viva".', x["D2"].value
    x = openpyxl.load_workbook(f"{p}/saida/grande_pronta.xlsx").active
    assert x.max_row == 5001 and x["C5001"].value == PRONTAS[1]
    print("ok  sem_titulo, lista.csv e grande")


if sys.argv[1] == "--conferir":
    conferir(sys.argv[2])
else:
    os.makedirs(f"{sys.argv[1]}/saida", exist_ok=True)
    gerar(sys.argv[1])
