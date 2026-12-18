"""Specify an sRGB output intent without flattening text, paths or placed graphics."""
from PIL import ImageCms
import pymupdf as f
from pathlib import Path
def tag(doc):
 cat=doc.pdf_catalog()
 if doc.xref_get_key(cat,'OutputIntents')[0]!='null':return False
 data=ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
 profile=doc.get_new_xref()
 doc.update_object(profile,'<< /N 3 /Alternate /DeviceRGB >>')
 doc.update_stream(profile,data)
 intent=doc.get_new_xref()
 doc.update_object(intent,'<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (sRGB IEC61966-2.1) /Info (sRGB) /DestOutputProfile %d 0 R >>'%profile)
 doc.xref_set_key(cat,'OutputIntents','[%d 0 R]'%intent)
 return True
if __name__=='__main__':
 for path in [*Path('PDF').glob('[0-9][0-9].pdf'),*Path('.').glob('Hales_Daniel_Design_7_Final_Presentation*.pdf')]:
  with f.open(path) as d:
   if tag(d):d.saveIncr()
  with f.open(path) as d:
   assert d.xref_get_key(d.pdf_catalog(),'OutputIntents')[0]=='array'
 print('ICC output intent checked')
