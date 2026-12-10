from pathlib import Path
import secrets, os
root=Path(__file__).resolve().parent.parent
if not (root/'.env').exists():
 password=secrets.token_urlsafe(32)
 (root/'.env').write_text(f'DATABASE_URL=postgresql://flowrisk:{password}@127.0.0.1:5453/flowrisk?schema=public\nPOSTGRES_PASSWORD={password}\nPORT=8093\nAPP_ORIGIN=http://localhost:5193\nNODE_ENV=development\n')
 os.chmod(root/'.env',0o600)
(root/'.local').mkdir(exist_ok=True)
if not (root/'.local/access.json').exists():
 import json
 (root/'.local/access.json').write_text(json.dumps({'email':'admin@flowrisk.local','password':secrets.token_urlsafe(18)},indent=2))
 os.chmod(root/'.local/access.json',0o600)
print('Configuración privada preparada. Credenciales en .local/access.json (no se muestran).')
