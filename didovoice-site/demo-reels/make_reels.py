import json,subprocess,numpy as np,os,re
SR=16000;SEG=7.0
d=json.load(open('../live/now.json'));S={s['id']:s for s in d}
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(raw,dtype=np.float32)
def best_window(i):
    x=load(f'mp3/{i}.mp3');hop=SR//10
    n=len(x)//hop
    if n<SEG*10+10:return 0.0,len(x)/SR
    e=np.array([np.sqrt((x[k*hop:(k+1)*hop]**2).mean()+1e-12) for k in range(n)]);db=20*np.log10(e)
    thr=np.percentile(db,90)-22;v=(db>thr).astype(float)
    W=int(SEG*10);best=(-1e9,0)
    for st in range(5,n-W-3):
        sc=v[st:st+W].mean()*2+(db[st:st+W].mean()-db.max())/20
        sc-= (v[st]==0)*0 # 시작이 무음이면 감점 없음(페이드 처리)
        if sc>best[0]:best=(sc,st)
    return best[1]/10,len(x)/SR
def pick(cats,prefer,k=8):
    pool=[s for s in d if s['category'] in cats and s.get('src') and os.path.exists(f"mp3/{s['id']}.mp3") and not re.search(r'샘플 · \d+$',s['title'])]
    def rank(s):
        p=next((n for n,w in enumerate(prefer) if w in s['title'] or w in (s.get('role') or '')),99)
        return (p,-int(bool(s.get('featured'))))
    pool.sort(key=rank);out=[];seen=set();used=set()
    FAM=['삼성','파워레인저','가면라이더','행정안전부','보건복지부','디즈니','카카오','페어리']
    for s in pool:
        key=re.sub(r' · \d+$','',s['title'])
        fam=next((f for f in FAM if f in s['title']),key)
        if key in seen or fam in used:continue
        seen.add(key);used.add(fam);out.append(s)
        if len(out)==k:break
    return out
REELS={
 'game-character':(['게임','캐릭터 연기 데모','특촬','애니메이션'],['트릭스터','만쥬','턱시도','버기','파워레인저','가면라이더','하스스톤','페어리','카오스','짱구','화이트데이']),
 'commercial':(['광고','방송 스팟'],['Nintendo','아사히','아디다스','포스코','맥심','토요타','써머스비','포켓몬','디즈니','SK']),
 'narration':(['내레이션'],['MBC','카카오','삼성','캐논','YTN','LS','ETRI','포스코']),
 'audio-description':(['화면해설'],['보건복지부','경찰청','문화체육관광부','행정안전부','질병관리청','해양경찰청','산림청','기획재정부']),
}
os.makedirs('reels/seg',exist_ok=True);meta={}
for name,(cats,pref) in REELS.items():
    items=pick(cats,pref);segs=[];cues=[];t=0.0
    for n,s in enumerate(items):
        st,dur=best_window(s['id']);ln=min(SEG,dur-st)
        out=f'reels/seg/{name}-{n}.wav'
        subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{st:.2f}','-t',f'{ln:.2f}','-i',f"mp3/{s['id']}.mp3",
          '-af',f'loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.25,afade=t=out:st={ln-0.45:.2f}:d=0.45,apad=pad_dur=0.35',
          '-ar','44100','-ac','2',out],check=True)
        cues.append(dict(at=round(t,1),id=s['id'],title=s['title'],role=s.get('role',''),category=s['category']))
        t+=ln+0.35;segs.append(out)
    lst=f'reels/{name}.txt';open(lst,'w').write(''.join(f"file '{os.path.abspath(p)}'\n" for p in segs))
    subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',lst,'-af','loudnorm=I=-16:TP=-1.5','-ar','44100','-b:a','192k',f'reels/demo-reel-{name}.mp3'],check=True)
    meta[name]=dict(file=f'media/demo-reel-{name}.mp3',duration=round(t,1),cues=cues)
    print(name,round(t,1),'s:',' / '.join(c['title'] for c in cues))
json.dump(meta,open('reels/reels.json','w'),ensure_ascii=False,indent=1)
