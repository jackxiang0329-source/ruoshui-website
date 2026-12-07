// Fixed probe sources shared by the direct WASM and native XeLaTeX controls.
export const xetexPrimitiveFixtures=Object.freeze(Object.fromEntries([
 ['xe-primitive-tfm','cmr10','RHMathPrimitiveTFM'],
 ['xe-primitive-otf','"[lmroman10-regular.otf]"','RHMathPrimitiveOTF'],
 ['xe-primitive-ttf-local','"[./rhmath-probe-native.ttf]"','RHMathPrimitiveTTF'],
 ['xe-primitive-family','"Latin Modern Roman"','RHMathPrimitiveFamily']
].map(([id,font,marker])=>[id,Object.freeze({engine:'xelatex',marker,source:[
 '\\immediate\\write16{RHMATH-PROBE:before-font}',
 '\\font\\RHProbeFont='+font+' at 10pt\\relax',
 '\\immediate\\write16{RHMATH-PROBE:after-font}',
 '\\shipout\\hbox{\\RHProbeFont '+marker+'}',
 '\\immediate\\write16{RHMATH-PROBE:after-shipout}',
 '\\csname @@end\\endcsname'
].join('\n')+'\n'})])));
