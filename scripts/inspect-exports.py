from pathlib import Path
from html import escape
import json
import pymupdf as fitz
from openpyxl import load_workbook
root=Path(__file__).resolve().parent.parent
out=root/'.local/export-review';out.mkdir(parents=True,exist_ok=True)
pdf=fitz.open(root/'examples/FlowRisk-riesgos.pdf')
for i,page in enumerate(pdf):
 page.get_pixmap(matrix=fitz.Matrix(1.3,1.3)).save(out/f'pdf-{i+1}.png')
 text=page.get_text()
 assert 'FlowRisk' in text
 assert len(text.strip())>150, f'Página {i+1} prácticamente vacía'
 assert all(block[3]<page.rect.height for block in page.get_text('blocks') if block[4].strip())
book=load_workbook(root/'examples/FlowRisk-riesgos.xlsx')
values=load_workbook(root/'examples/FlowRisk-riesgos.xlsx',data_only=True)
assert book.sheetnames==['Resumen','Registro de riesgos','Evaluaciones','Controles','Acciones','Dependencias','Incidencias']
assert values['Resumen']['C6'].value==values['Registro de riesgos'].max_row-5
for row in range(6,values['Registro de riesgos'].max_row+1):
 s=values['Registro de riesgos'];p=s.cell(row,8).value;i=s.cell(row,9).value
 assert s.cell(row,10).value==(p*i if p is not None and i is not None else None)
for sheet in book:
 assert sheet.freeze_panes=='A6'
 assert len(sheet.tables)==1
 body=[]
 for row in sheet.iter_rows(min_row=1,max_row=min(sheet.max_row,12),min_col=2,max_col=sheet.max_column):
  cells=[]
  height=sheet.row_dimensions[row[0].row].height or 15
  for cell in row:
   v=values[sheet.title][cell.coordinate].value
   if hasattr(v,'strftime'):v=v.strftime('%d/%m/%Y')
   font=cell.font;color='#'+font.color.rgb[-6:] if font.color and font.color.type=='rgb' else '#20242c'
   bg='#'+cell.fill.fgColor.rgb[-6:] if cell.fill.patternType=='solid' and cell.fill.fgColor.type=='rgb' else 'transparent'
   dimension=next((d for d in sheet.column_dimensions.values() if d.min<=cell.column<=d.max),None)
   width=(dimension.width if dimension else 13)*7
   align='right' if isinstance(v,(int,float)) else 'left'
   wrap='normal' if cell.alignment.wrap_text else 'nowrap'
   cells.append(f'<td style="width:{width}px;min-width:{width}px;height:{height}pt;font-family:{escape(font.name or "Arial")};font-size:{font.sz or 10}pt;font-weight:{700 if font.bold else 400};color:{color};background:{bg};white-space:{wrap};text-align:{align}">{escape(str(v if v is not None else ""))}</td>')
  body.append('<tr>'+''.join(cells)+'</tr>')
 widths=[next((d.width for d in sheet.column_dimensions.values() if d.min<=col<=d.max),13)*7 for col in range(2,sheet.max_column+1)]
 columns='<colgroup>'+''.join(f'<col style="width:{w}px">' for w in widths)+'</colgroup>'
 (out/(sheet.title.replace(' ','-')+'.html')).write_text('<!doctype html><meta charset="utf-8"><style>body{background:white;margin:20px}table{border-collapse:collapse;table-layout:fixed}td{border:1px solid #e1e4e9;padding:2px 6px;vertical-align:middle;box-sizing:border-box;overflow-wrap:break-word}</style><table style="width:'+str(sum(widths))+'px">'+columns+''.join(body)+'</table>')
print(json.dumps({'pdf_pages':len(pdf),'xlsx_sheets':len(book.sheetnames),'risks':values['Resumen']['C6'].value,'status':'Estructura, fórmulas cacheadas y tipado verificados'},ensure_ascii=False))
