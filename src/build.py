from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
page=(root/'dist/index.html').read_text().replace('<title>', '<meta name="shared-store" content="1"><title>',1)
script=page.split('const models=')[1].split('function draw')[0].strip().rstrip(';')
import ast
models=ast.literal_eval(script)
seeds=[dict(id='bike-'+str(i),type=i,name=m[0],price=int(''.join(filter(str.isdigit,m[2]))),desc=m[5],gift='',video='') for i,m in enumerate(models)]
source=(root/'src/api.mjs').read_text()+'\nconst html='+json.dumps(page)+';\nconst seeds='+json.dumps(seeds)+';\nexport default {fetch(request,env){return handle(request,env,html,seeds)}};'
(root/'dist/server/index.js').write_text(source)
