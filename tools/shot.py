# Headless screenshots. usage: shot.py prefix [w h] [query]; steps on stdin as JSON [[name, js, waitMs], ...]; names starting with _ take no picture
import sys,json
from playwright.sync_api import sync_playwright
steps=json.load(sys.stdin); pre=sys.argv[1]; w,h=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (1600,900)
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'])
    g=b.new_page(viewport=dict(width=w,height=h)); g.on('console',lambda m:print('>',m.type,m.text[:1500]) if m.type in('error','warning') else None); g.on('pageerror',lambda e:print('ERR',str(e)[:1500]))
    g.goto('http://localhost:5187/'+(sys.argv[4] if len(sys.argv)>4 else '')); g.wait_for_function('window.app&&app.S.buf.length>0',timeout=30000)
    for n,js,ms in steps:
        if js: r=g.evaluate(js); print(n,json.dumps(r)[:900]) if r is not None else None
        g.wait_for_timeout(ms)
        if not n.startswith('_'): g.screenshot(path=pre+n+'.png')
    b.close()
