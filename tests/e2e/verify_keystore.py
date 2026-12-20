"""用独立实现（argon2-cffi + cryptography）解密 keystore.py 导出的文件。"""
import base64, glob, json, os, sys
from argon2.low_level import hash_secret_raw, Type
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
WORK = os.environ.get('MP_WORK')
files = sorted(glob.glob(os.path.join(WORK or '.', 'kst', 'MediaPOPUP-keystore_*.json')))
if not files: sys.exit('no exported keystore found; run keystore.py first with the same MP_WORK')
ks = json.load(open(files[-1])); v = ks['vault']; k = v['kdf']
key = hash_secret_raw(b'correct horse battery', base64.b64decode(v['salt']), time_cost=k['t'], memory_cost=k['m'], parallelism=k['p'], hash_len=32, type=Type.ID)
aad = json.dumps({'v': 3, 'kdf': {'name': 'argon2id', 'm': k['m'], 't': k['t'], 'p': k['p']}}, separators=(',', ':')).encode()
entries = json.loads(AESGCM(key).decrypt(base64.b64decode(v['iv']), base64.b64decode(v['data']), aad))['entries']
print('VERIFY independent decrypt OK:', [e['name'] for e in entries])
