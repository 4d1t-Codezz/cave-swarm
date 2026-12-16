# Frame cost with the frame cap off, at 2560x1440
import sys
from playwright.sync_api import sync_playwright
M='''()=>new Promise(r=>{let n=0,t,w=0,p;const gl=app.R.getContext(),px=new Uint8Array(4);const f=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const q=performance.now();if(n===20)t=q;else if(n>20)w=Math.max(w,q-p);p=q;if(++n>320)r([(q-t)/300,w]);else requestAnimationFrame(f)};requestAnimationFrame(f)})'''
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',headless=True,args=['--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--disable-gpu-vsync','--disable-frame-rate-limit'])
    g=b.new_page(viewport=dict(width=2560,height=1440)); g.on('pageerror',lambda e:print('ERR',e)); g.goto('http://localhost:5187/?seed=4'); g.wait_for_function('window.app&&app.S.buf.length>0'); g.evaluate('app.lock=1')
    for name,js,ms in [('start','0',4000),('ride early','app.ride(1)',3000),('late overview','app.ride(-1);app.skip(80)',26000),('late ride','app.ride(1)',2500)]:
        g.evaluate(js); g.wait_for_timeout(ms); r=g.evaluate(M); print(name,'%.1f ms average, %.1f ms worst'%tuple(r),'points',g.evaluate('app.cloud.n'),'sim clock',g.evaluate('app.S.rt'))
    b.close()
