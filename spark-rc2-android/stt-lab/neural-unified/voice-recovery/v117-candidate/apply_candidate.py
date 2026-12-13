"""Apply bounded SPARK v117 candidate to a v116 source tree (no build)."""
from pathlib import Path
import sys

def transform(s):
    def rep(a,b):
        nonlocal s
        if s.count(a)!=1: raise ValueError(f'Expected exactly one anchor: {a[:80]}')
        s=s.replace(a,b,1)
    if 'function interpretFinal(' in s:
        rep('if(a)return {kind:"answer-preview",value:a[1].toUpperCase()};','''if(a)return {kind:"answer-preview",value:a[1].toUpperCase()};
  const numeric=s.match(/^(?:(?:raspunsul|varianta|raspuns) )?(1|2|3|unu|unul|una|doi|doua|trei)$/);
  if(numeric)return {kind:"answer-preview",value:({"1":"A",unu:"A",unul:"A",una:"A","2":"B",doi:"B",doua:"B","3":"C",trei:"C"})[numeric[1]]};''')
        rep('const commands={"urmatoarea intrebare":"next",','const commands={"urmatoarea":"next","urmatoarea intrebare":"next",')
    if 'function confirmationValue(' in s:
        rep('return m?m[1].toUpperCase():null;','return t==="da"?expected:m?m[1].toUpperCase():null;')
    if 'function initialSession(' in s:
        rep('    case "voice-confirm":','''    case "voice-reject":
      if(n.enabled&&n.voiceConfirmation&&n.phase==="confirm"&&exact()&&n.pending?.kind==="answer"&&e.explicit===true){n.retries=0;listen();}
      break;
    case "voice-confirm":''')
    if 'const v=helper.confirmationValue(' in s:
        rep('status.textContent="Spune: confirm varianta "+f.value;','status.textContent="Confirmi varianta "+f.value+"? Spune da sau nu.";')
        rep('"Am înțeles varianta "+f.value+". Spune confirm varianta "+f.value+" sau confirmă manual."','"Varianta "+f.value+"?"')
        rep('    const v=helper.confirmationValue(value,state.pending?.value);','''    if(value.length>0&&value.length<=5&&value.every(x=>helper.normalizeVoice(x)==="nu")){
      dispatch({type:"voice-reject",...match(),explicit:true});return;
    }
    const v=helper.confirmationValue(value,state.pending?.value);''')
        rep('Întreruperea vocală experimentală oprește citirea; răspunde când apare Te ascult.','Întreruperea vocală în timpul citirii nu este activă; răspunde când apare Te ascult.')
    return s

if __name__=='__main__':
    root=Path(sys.argv[1]); recovery=root/'spark-rc2-android/stt-lab/neural-unified/voice-recovery'; stt=root/'spark-rc2-android/stt-lab'
    paths=[recovery/'handsfree_session.cjs',recovery/'voice_host.js',stt/'stt_policy.cjs',stt/'unified/unified_helpers.cjs']
    outputs=[(p,transform(p.read_text(encoding='utf-8'))) for p in paths]
    for p,s in outputs:p.write_text(s,encoding='utf-8')
