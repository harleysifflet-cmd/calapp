import random, math, sys
random.seed(7)
FONTS='/tmp/claude-1000/s/579726756457/scratchpad/fonts'
INK='#15120f'; LW=2.4
SKIN,SKIN_S='#f0c7a0','#d49c76'
MOSS,MOSS_S='#3e5f36','#2a4326'
BARK,BARK_S='#6e4727','#4b2f18'
HAIR,HAIR_S,HAIR_H='#1d3324','#112019','#4f9482'
def pines(y0, amp, col, n, hmin, hmax, wmin, wmax, op=1):
    out=[]; x=-20
    while x<640:
        w=random.uniform(wmin,wmax); h=random.uniform(hmin,hmax)
        base=y0+random.uniform(-amp,amp); cx=x+w/2; tiers=5
        pts=[(x,base+40)]
        for t in range(tiers):
            yy=base-h*(t/tiers); ww=w/2*(1-t/tiers)
            pts+= [(cx-ww,yy),(cx-ww*0.45,yy-h/tiers*0.35)]
        pts.append((cx,base-h))
        for t in reversed(range(tiers)):
            yy=base-h*(t/tiers); ww=w/2*(1-t/tiers)
            pts+= [(cx+ww*0.45,yy-h/tiers*0.35),(cx+ww,yy)]
        pts.append((x+w,base+40))
        out.append('M'+' L'.join(f'{a:.1f} {b:.1f}' for a,b in pts)+' Z')
        x+=w*random.uniform(0.55,0.8)
    return f'<path d="{" ".join(out)}" fill="{col}" opacity="{op}"/>'
def embers():
    out=[]
    for i in range(70):
        side=random.random()
        x = random.uniform(10,190) if side<0.45 else (random.uniform(420,590) if side<0.9 else random.uniform(150,450))
        y = random.uniform(30,780)
        r = random.choice([1.2,1.6,2,2.4,3,4]) if random.random()<0.85 else random.uniform(6,11)
        col = random.choice(['#f6d36b','#f6d36b','#d9f28a','#ffe9a8'])
        f = 'url(#bloom)' if r<5 else 'url(#bokeh)'
        op = random.uniform(0.55,1) if r<5 else random.uniform(0.25,0.45)
        out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{col}" opacity="{op:.2f}" filter="{f}"/>')
    return ''.join(out)
def wing(base, tip, width, up):
    (bx,by),(tx,ty)=base,tip
    dx,dy=tx-bx,ty-by; L=math.hypot(dx,dy); nx,ny=-dy/L,dx/L
    if not up: nx,ny=-nx,-ny
    p1=(bx+dx*0.35+nx*width, by+dy*0.35+ny*width); p2=(bx+dx*0.85+nx*width*0.7, by+dy*0.85+ny*width*0.7)
    q1=(bx+dx*0.5-nx*width*0.35, by+dy*0.5-ny*width*0.35)
    d=f'M{bx} {by} C{p1[0]:.1f} {p1[1]:.1f} {p2[0]:.1f} {p2[1]:.1f} {tx} {ty} Q{q1[0]:.1f} {q1[1]:.1f} {bx} {by} Z'
    veins=[]
    for k in range(1,7):
        t=k/7; mx,my=bx+dx*t,by+dy*t
        w_out=width*(0.55+0.45*math.sin(math.pi*t))*0.85; w_in=width*0.3
        veins.append(f'M{mx-nx*w_in*math.sin(math.pi*t):.1f} {my-ny*w_in*math.sin(math.pi*t):.1f} L{mx+nx*w_out:.1f} {my+ny*w_out:.1f}')
    for s in (0.25,0.55):
        veins.append(f'M{bx} {by} Q{bx+dx*0.5+nx*width*s*1.4:.1f} {by+dy*0.5+ny*width*s*1.4:.1f} {tx} {ty}')
    return (f'<path d="{d}" fill="url(#wingfill)" stroke="#a8ecd2" stroke-width="1.6" stroke-opacity="0.85"/>'
            f'<path d="{" ".join(veins)}" fill="none" stroke="#a8ecd2" stroke-width="0.9" stroke-opacity="0.55"/>')

svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="1200" height="1600">
<defs>
<style>
@font-face{{font-family:NP;src:url('file://{FONTS}/NationalPark-Bold.ttf')}}
@font-face{{font-family:JuraL;src:url('file://{FONTS}/Jura-Light.ttf')}}
</style>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#091a25"/><stop offset="0.45" stop-color="#143a45"/><stop offset="0.8" stop-color="#2f5f55"/><stop offset="1" stop-color="#4f7a5c"/></linearGradient>
<radialGradient id="halo" cx="0.55" cy="0.33" r="0.45"><stop offset="0" stop-color="#f3d27a" stop-opacity="0.35"/><stop offset="1" stop-color="#f3d27a" stop-opacity="0"/></radialGradient>
<linearGradient id="wingfill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8fff0" stop-opacity="0.42"/><stop offset="1" stop-color="#7fe0c0" stop-opacity="0.16"/></linearGradient>
<filter id="bloom" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="bokeh" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="3.5"/></filter>
<filter id="haze"><feGaussianBlur stdDeviation="1.6"/></filter>
<filter id="glow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>
<rect width="600" height="800" fill="url(#sky)"/>
<rect width="600" height="800" fill="url(#halo)"/>
<g filter="url(#haze)">{pines(560,30,'#2a5752',20,150,260,60,110,0.55)}{pines(640,30,'#1c4343',18,200,320,70,130,0.8)}</g>
{pines(760,25,'#0f2b2e',14,260,400,90,160,1)}
<g>{embers()}</g>

<g id="wings">
{wing((320,450),(50,250),70,True)}{wing((320,470),(80,440),40,False)}
{wing((340,450),(590,230),70,False)}{wing((340,470),(578,430),40,True)}
</g>

<g stroke="{INK}" stroke-width="{LW}" stroke-linejoin="round" stroke-linecap="round">
<g transform="translate(0 -36) translate(330 400) scale(0.9) translate(-330 -400)"><!-- wand-rifle slung behind near shoulder -->
<path d="M240 452 L128 286 L138 280 L252 444 Z" fill="{BARK}"/>
<path d="M172 344 L182 337 M158 322 L168 315 M192 372 L202 365" fill="none" stroke="#8fd06a" stroke-width="3"/>
<path d="M136 282 Q120 256 132 244 Q146 252 136 282 Z" fill="#8fd06a"/>
<circle cx="126" cy="258" r="16" fill="#e8ffb0" opacity="0.6" stroke="none" filter="url(#glow)"/>
<ellipse cx="127" cy="262" rx="7" ry="10" transform="rotate(-34 127 262)" fill="#d9ff9a"/>

</g>
<!-- hair: back mass, ponytail, fall behind neck -->
<path d="M254 222 L246 168 L276 136 L322 122 L366 130 L392 158 L476 88 L458 138 L552 106 L486 168 L566 184 L478 208 L526 246 L430 236 L412 266 L420 372 L396 334 L384 386 L352 330 L298 330 L262 380 L262 300 Z" fill="{HAIR}"/>
<path d="M392 158 L476 88 L458 138 L552 106 L486 168 L566 184 L478 208 L430 236 L402 214 Z" fill="{HAIR_S}" stroke="none"/>
<path d="M404 286 L420 372 L396 334 L384 386 L372 300 Z" fill="{HAIR_S}" stroke="none"/>
<path d="M404 160 L466 104 M430 178 L530 120 M440 200 L548 186 M412 290 L416 352" fill="none" stroke="{HAIR_H}" stroke-width="2.2"/>

<!-- neck -->
<path d="M302 312 L306 392 L352 392 L354 318 Z" fill="{SKIN}"/>
<path d="M304 326 Q330 352 354 330 L352 392 L322 392 Z" fill="{SKIN_S}" stroke="none"/>

<g transform="translate(0 -36) translate(330 400) scale(0.9) translate(-330 -400)"><!-- torso -->
<path d="M206 452 L222 428 C252 414 278 408 300 404 L358 402 C390 406 414 414 432 424 L446 446 C454 500 444 610 424 800 L420 920 L240 920 L236 800 C226 700 198 560 212 448 Z" fill="{MOSS}"/>
<path d="M398 424 C424 436 438 456 442 486 C448 590 436 700 424 800 L420 920 L378 920 L380 800 C396 700 408 600 398 424 Z" fill="{MOSS_S}" stroke="none"/>
<path d="M216 500 Q236 610 240 920 M330 524 L338 920 M226 470 Q326 520 432 470" fill="none" stroke="#86ad72" stroke-width="1.8"/>
<path d="M296 392 L362 390 L366 418 Q330 430 292 420 Z" fill="{MOSS_S}"/>
<path d="M298 410 Q330 420 364 408" fill="none" stroke="#86ad72" stroke-width="1.6"/>

<!-- bark chest guard -->
<path d="M240 450 Q328 482 416 446 L406 524 Q330 556 254 526 Z" fill="{BARK}"/>
<path d="M364 474 Q392 464 416 446 L406 524 Q384 536 358 542 Z" fill="{BARK_S}" stroke="none"/>
<path d="M250 462 Q328 490 410 460" fill="none" stroke="#9a6a3c" stroke-width="1.8"/>
<path d="M328 482 Q312 500 328 524 Q344 500 328 482 Z M328 488 L328 520" fill="#7fbf5a" stroke-width="1.6"/>

<path d="M230 752 L430 748 L428 776 L232 780 Z" fill="{BARK}"/>
<path d="M380 750 L430 748 L428 776 L378 778 Z" fill="{BARK_S}" stroke="none"/>
<path d="M318 746 L344 746 L344 782 L318 782 Z" fill="#d9a441"/><path d="M324 754 L338 754 L338 774 L324 774 Z" fill="{BARK}" stroke-width="1.4"/>
<!-- bandolier -->
<path d="M216 452 L234 440 L460 728 L440 748 Z" fill="#4a2e16"/>
<g fill="#b07a3c" stroke-width="1.6">
<ellipse cx="262" cy="506" rx="7" ry="9" transform="rotate(-40 262 506)"/><ellipse cx="306" cy="562" rx="7" ry="9" transform="rotate(-40 306 562)"/>
<ellipse cx="350" cy="618" rx="7" ry="9" transform="rotate(-40 350 618)"/><ellipse cx="394" cy="674" rx="7" ry="9" transform="rotate(-40 394 674)"/>
</g>
<g fill="#5a3a1e" stroke-width="1.4">
<path d="M255 499 Q262 492 271 499 L267 504 Q262 501 259 504 Z"/><path d="M299 555 Q306 548 315 555 L311 560 Q306 557 303 560 Z"/>
<path d="M343 611 Q350 604 359 611 L355 616 Q350 613 347 616 Z"/><path d="M387 667 Q394 660 403 667 L399 672 Q394 669 391 672 Z"/>
</g>

<!-- far arm: guard raised -->
<path d="M418 432 C450 446 472 490 476 548 L466 592 L434 584 C432 548 424 512 404 488 Z" fill="{MOSS}"/><path d="M422 440 Q442 454 450 484" fill="none" stroke="#86ad72" stroke-width="1.8"/>
<path d="M444 456 C462 490 472 526 472 560 L466 592 L452 588 C456 548 454 510 444 456 Z" fill="{MOSS_S}" stroke="none"/>
<path d="M436 586 L470 594 L452 548 L420 512 L400 530 Z" fill="{BARK}"/>
<path d="M444 584 L466 590 L452 556 Z" fill="{BARK_S}" stroke="none"/>
<path d="M404 476 Q420 466 436 476 Q446 490 442 512 Q432 528 414 528 Q398 524 394 508 Q392 488 404 476 Z" fill="{SKIN}"/>
<path d="M406 478 Q410 490 404 502 M418 474 Q422 488 416 502 M430 478 Q434 492 428 506" fill="none" stroke-width="1.6"/>
<path d="M394 504 Q404 514 424 508" fill="none" stroke-width="1.6"/>
<path d="M440 494 Q446 512 432 526 Q424 530 414 528 Q430 516 440 494 Z" fill="{SKIN_S}" stroke="none"/>

</g>
<!-- ears + face -->
<path d="M264 242 L186 182 L206 218 L270 286 Z" fill="{SKIN}"/>
<path d="M252 242 L206 200 L218 228 L258 266" fill="none" stroke="{SKIN_S}" stroke-width="4.5"/>
<path d="M370 210 L408 168 L378 240 Z" fill="{SKIN_S}"/>
<path d="M258 196 C254 232 254 262 264 288 C276 312 300 328 326 334 C342 320 356 300 362 276 C366 256 368 238 366 220 L364 196 Z" fill="{SKIN}"/>
<path d="M366 222 C368 256 360 292 344 316 L326 334 C336 310 344 284 346 254 Z" fill="{SKIN_S}" stroke="none"/>
<path d="M260 228 L366 222 L366 238 Q314 232 262 244 Z" fill="{SKIN_S}" stroke="none" opacity="0.9"/>
<ellipse cx="282" cy="290" rx="10" ry="5" fill="#e8a088" opacity="0.45" stroke="none"/>
<path d="M338 266 L344 288 Q341 292 334 292" fill="none" stroke-width="1.8"/>
<path d="M344 288 Q348 291 344 294 L336 294 Z" fill="{SKIN_S}" stroke="none"/>
<path d="M315 309 Q330 307 344 301" fill="none" stroke-width="2"/><path d="M344 301 L347 299" fill="none" stroke-width="1.4"/>
<path d="M321 312 Q330 318 339 312 Q331 314 321 312 Z" fill="#d98b7a" stroke="#b56a5a" stroke-width="1.2"/>

<!-- eyes -->
<clipPath id="eyeN"><path d="M266 258 C274 240 302 234 324 246 C320 264 306 276 288 276 C276 276 270 268 266 258 Z"/></clipPath>
<clipPath id="eyeF"><path d="M336 250 C343 239 356 237 365 242 C364 257 356 266 347 266 C341 266 338 259 336 250 Z"/></clipPath>
<path d="M266 258 C274 240 302 234 324 246 C320 264 306 276 288 276 C276 276 270 268 266 258 Z" fill="#fbf6ee" stroke-width="1.1"/>
<path d="M336 250 C343 239 356 237 365 242 C364 257 356 266 347 266 C341 266 338 259 336 250 Z" fill="#fbf6ee" stroke-width="1.1"/>
<g clip-path="url(#eyeN)" stroke="none"><circle cx="301" cy="257" r="14.5" fill="#d4921f"/><path d="M280 238 H324 V250 Q302 245 280 251 Z" fill="#8a5410"/><circle cx="302" cy="258" r="6.5" fill="{INK}"/><circle cx="307" cy="252" r="3" fill="#fff"/><circle cx="296" cy="265" r="1.5" fill="#fff"/></g>
<g clip-path="url(#eyeF)" stroke="none"><circle cx="353" cy="253" r="10" fill="#d4921f"/><path d="M338 236 H366 V246 Q352 243 338 248 Z" fill="#8a5410"/><circle cx="353" cy="254" r="4.5" fill="{INK}"/><circle cx="356" cy="250" r="2.2" fill="#fff"/></g>
<path d="M262 256 C272 236 302 230 328 244 L323 249 C302 239 278 243 268 259 Z M262 256 L250 247 L266 252" fill="{INK}" stroke-width="1.2"/>
<path d="M334 249 C342 237 358 234 368 241 L364 244 C356 240 344 242 338 252 Z M368 241 L375 235 L366 246" fill="{INK}" stroke-width="1.2"/>
<path d="M274 278 Q288 282 304 276" fill="none" stroke-width="1.1"/>
<path d="M266 226 L318 234 L316 240 L268 233 Z" fill="{INK}" stroke-width="0.8"/>
<path d="M342 233 L366 223 L367 228 L344 238 Z" fill="{INK}" stroke-width="0.8"/>

<!-- front hair: sweeping blade bangs + framing lock -->
<path d="M252 214 L248 172 L268 148 L258 124 L294 136 L306 106 L326 132 L358 118 L354 142 L386 156 L390 190 L378 236 Q370 210 356 200 L344 230 Q338 202 322 190 L298 234 Q296 208 284 198 L264 232 Z" fill="{HAIR}"/>
<path d="M322 190 L298 234 L306 200 Z M356 200 L344 230 L346 204 Z" fill="{HAIR_S}" stroke="none"/>
<path d="M262 196 L270 160 M286 148 L300 122 M322 142 L348 128 M364 160 L382 184 M300 196 L290 222" fill="none" stroke="{HAIR_H}" stroke-width="2.4"/>
<path d="M256 206 L246 336 L262 300 L270 340 L274 252 Z" fill="{HAIR}"/>
<path d="M254 232 L250 306" fill="none" stroke="{HAIR_H}" stroke-width="2"/>
<path d="M376 210 L392 324 L374 286 L366 232 Z" fill="{HAIR_S}"/>

<g transform="translate(0 -36) translate(330 400) scale(0.9) translate(-330 -400)"><!-- near arm: foreground fist -->
<path d="M212 448 C182 480 170 540 178 596 L192 632 L236 616 C230 576 232 536 242 500 Z" fill="#46693d"/><path d="M214 456 Q198 474 192 506" fill="none" stroke="#86ad72" stroke-width="1.8"/>
<path d="M184 500 C176 540 178 580 188 616 L202 628 C192 586 190 540 194 500 Z" fill="{MOSS_S}" stroke="none"/>
<path d="M188 624 L238 608 L290 628 L272 686 L214 684 Z" fill="{BARK}"/>
<path d="M194 636 Q232 626 278 642 M204 662 Q236 654 274 666" fill="none" stroke="#8fd06a" stroke-width="2.6"/>
<path d="M262 612 Q268 602 280 606 Q288 596 300 602 Q310 596 320 606 Q330 610 326 620 Q334 640 328 662 Q320 690 292 698 Q262 700 250 680 Q242 654 250 632 Q254 620 262 612 Z" fill="{SKIN}"/>
<path d="M266 618 Q274 638 268 656 M284 610 Q294 630 288 650 M302 610 Q312 630 306 652 M318 620 Q326 638 320 658" fill="none" stroke-width="1.8"/>
<path d="M254 664 Q272 676 300 670" fill="none" stroke-width="1.8"/>
<path d="M320 658 Q330 656 328 666 Q320 690 292 698 Q310 682 320 658 Z" fill="{SKIN_S}" stroke="none"/>
</g>
</g>

<g font-family="JuraL" fill="#d9e8df">
<text x="560" y="44" font-size="11" text-anchor="end" letter-spacing="3">PLATE 01</text>
<line x1="470" y1="52" x2="560" y2="52" stroke="#d9e8df" stroke-width="0.6" opacity="0.7"/>
<text x="32" y="86" font-size="10" letter-spacing="2.2">FOREST RANGER CORPS</text>
<text x="32" y="100" font-size="10" letter-spacing="2.2" opacity="0.7">CALISTHENICS DIVISION</text>
</g>
<text x="30" y="66" font-family="NP" font-size="26" fill="#f3ead2" letter-spacing="3">TINK THE STRONG</text>
</svg>'''
open(sys.argv[1],'w').write(svg)
