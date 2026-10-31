"""Generate isolated synthetic PDFs only; never read user documents."""
import sys
from pathlib import Path
from io import BytesIO
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter, landscape
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DictionaryObject, NameObject, NumberObject, DecodedStreamObject, ArrayObject
from PIL import Image

root = Path(sys.argv[1]).resolve()
project = Path(__file__).resolve().parents[2]
if not root.is_relative_to(project / 'windows' / 'tests') or not root.parent.name.startswith('browser-mac-port-'):
    raise ValueError('Synthetic fixtures must remain in the isolated test run')
root.mkdir(parents=True, exist_ok=True)
font = Path('/System/Library/Fonts/Supplemental/Arial Unicode.ttf')
pdfmetrics.registerFont(TTFont('FixtureKorean', str(font)))
c = canvas.Canvas(str(root / 'two-pages.pdf'), pagesize=letter)
for index in range(2):
    c.setPageSize(letter if index == 0 else landscape(letter))
    c.setFont('FixtureKorean', 22)
    c.drawString(50, 540, 'PAGE ONE' if index == 0 else 'PAGE TWO')
    c.drawString(50, 500, '한글 PDF 미리보기' if index == 0 else '두 번째 페이지')
    c.setFillColorRGB(.8, .1, .1) if index == 0 else c.setFillColorRGB(.1, .6, .2)
    c.rect(50, 100, 250, 180, fill=1, stroke=0)
    c.showPage()
c.save()
writer = PdfWriter()
writer.append(PdfReader(root / 'two-pages.pdf'))
writer.encrypt('slate-test-password', algorithm='AES-256')
writer.write(root / 'protected.pdf')

pdfmetrics.registerFont(UnicodeCIDFont('HYSMyeongJo-Medium'))
c = canvas.Canvas(str(root / 'cjk.pdf'), pagesize=letter)
c.setFont('HYSMyeongJo-Medium', 22)
c.drawString(50, 680, 'CJK 한글 글꼴 테스트')
c.save()

image = Image.new('RGB', (80, 80), (20, 90, 210))
encoded = BytesIO()
image.save(encoded, format='JPEG2000')
writer = PdfWriter()
page = writer.add_blank_page(width=400, height=400)
image_object = DecodedStreamObject()
image_object.set_data(encoded.getvalue())
image_object.update({NameObject('/Type'):NameObject('/XObject'), NameObject('/Subtype'):NameObject('/Image'), NameObject('/Width'):NumberObject(80), NameObject('/Height'):NumberObject(80), NameObject('/ColorSpace'):NameObject('/DeviceRGB'), NameObject('/BitsPerComponent'):NumberObject(8), NameObject('/Filter'):NameObject('/JPXDecode')})
page[NameObject('/Resources')] = DictionaryObject({NameObject('/XObject'):DictionaryObject({NameObject('/Im1'):writer._add_object(image_object)})})
content = DecodedStreamObject()
content.set_data(b'q 200 0 0 200 100 100 cm /Im1 Do Q')
page[NameObject('/Contents')] = writer._add_object(content)
writer.write(root / 'jpx.pdf')
(root / 'invalid.pdf').write_bytes(b'%PDF-1.7\nNot a valid document')
print('Created five synthetic PDF fixtures, including Korean fonts, password protection and JPEG2000.')
