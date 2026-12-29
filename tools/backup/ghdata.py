import hashlib, subprocess, json, base64, time
REPO = 'ZANReping/undying'
def api(endpoint, payload=None, raw=False, patch=False, missing=False):
    cmd = ['gh','api','repos/'+REPO+'/'+endpoint]
    if raw:
        cmd += ['-H','Accept: application/vnd.github.raw+json']
    if payload is not None:
        cmd += ['-X','PATCH' if patch else 'POST','--input','-']
    for attempt in range(4):
        try:
            result = subprocess.run(cmd, input=json.dumps(payload).encode() if payload is not None else None,
                                    stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=170)
        except subprocess.TimeoutExpired:
            if attempt>=3:raise
            continue
        if result.returncode == 0:
            return result.stdout if raw else json.loads(result.stdout)
        problem = result.stderr.decode(errors='replace')[:260]
        if missing and 'HTTP 404' in problem:
            return None
        if any(x in problem for x in ('HTTP 401','HTTP 403','HTTP 400','HTTP 422','HTTP 413','HTTP 404')) or attempt>2:
            raise RuntimeError(endpoint+' '+problem)
        print('Retry',endpoint[:32],problem[:120],flush=True)
        time.sleep(2**(attempt+1))
def oid(data):
    return hashlib.sha1(b'blob %d\0'%len(data)+data).hexdigest()
def send(data):
    sha = api('git/blobs',dict(content=base64.b64encode(data).decode(), encoding='base64'))['sha']
    if oid(data)!=sha: raise ValueError('Git blob ID mismatch')
    return sha
def readblob(sha):
    data = api('git/blobs/'+sha,raw=True)
    if oid(data) != sha: raise ValueError('Git response mismatch ' + sha + ' received '+str(len(data)))
    return data
