from common import *
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'review'))
import importlib.util
spec=importlib.util.spec_from_file_location('stage_views',sys.path[0]+'/views.py')
views=importlib.util.module_from_spec(spec)
spec.loader.exec_module(views)
views.out=out
views.read=lambda n:{k:m for k,m in read(n,d).items() if k[:2] in ('05','11')}
views.run(False)
