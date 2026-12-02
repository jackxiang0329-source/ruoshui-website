// Use the already locked upstream CodeMirror packages. Keep the textarea as the canonical
// source for existing persistence/compile code and as a fallback if the optional chunk fails.
import {EditorState,Compartment,Transaction} from '@codemirror/state';
import {EditorView,keymap} from '@codemirror/view';
import {basicSetup} from 'codemirror';
import {indentWithTab} from '@codemirror/commands';
import {latex} from 'codemirror-lang-latex';
import {bibtex} from 'codemirror-lang-bib';
import {oneDark} from '@codemirror/theme-one-dark';
import {autocompletion,snippet,completionStatus} from '@codemirror/autocomplete';
import {linter,lintGutter,lintKeymap,openLintPanel,forceLinting} from '@codemirror/lint';
import {Prec} from '@codemirror/state';
import {latexCompletion,MATH_SNIPPETS,environmentHints,environmentCloseEdit} from './policy.mjs';
export function createProfessionalEditor({parent,source,path,onCompile,onSave,getCompletionIndex}){
 const editable=new Compartment();
 const tex=/\.(tex|ltx|cls|sty|tikz)$/i.test(path),lintTex=/\.(tex|ltx)$/i.test(path);
 // The pinned language package supplies its own autocompletion override by default.
 // RHMath owns the TeX override; do not register the language package's second one.
 const lang=tex?latex({enableAutocomplete:false,enableLinting:false}):/\.bib$/i.test(path)?bibtex():[];
 let view;
 const access=busy=>[EditorView.editable.of(!busy),EditorState.readOnly.of(busy)];
 const anchor=source.selectionDirection==='backward'?source.selectionEnd:source.selectionStart,head=source.selectionDirection==='backward'?source.selectionStart:source.selectionEnd;
 const closeEnvironment=editor=>{
  if(!lintTex||editor.state.readOnly||editor.composing||completionStatus(editor.state)==='active'||editor.state.selection.ranges.length!==1||!editor.state.selection.main.empty)return false;
  const edit=environmentCloseEdit(editor.state.doc.toString(),editor.state.selection.main.head);
  if(!edit)return false;
  editor.dispatch({changes:{from:edit.from,to:edit.to,insert:edit.insert},selection:{anchor:edit.cursor},scrollIntoView:true,userEvent:'input'});
  return true;
 };
 const state=EditorState.create({doc:source.value,selection:{anchor,head},extensions:[
  basicSetup,lang,EditorView.lineWrapping,editable.of(access(source.disabled)),
  ...(lintTex?[lintGutter(),Prec.highest(keymap.of(lintKeymap)),linter(editor=>environmentHints(editor.state.doc.toString()).map(x=>({from:x.from,to:x.to,severity:'warning',message:x.message})),{delay:750}),Prec.high(keymap.of([{key:'Enter',run:closeEnvironment}]))]:[]),
  ...(/\.(tex|ltx|cls|sty|tikz)$/i.test(path)?[autocompletion({override:[context=>{
   if(context.state.readOnly||context.state.doc.length>1024*1024)return null;
   const text=context.state.doc.toString(),index=getCompletionIndex(text),match=latexCompletion(text,context.pos,index);
   if(!match)return null;
   return {...match,filter:false,options:match.options.map(option=>({label:option.label,type:option.type,detail:option.type==='package'?'宏包名称（可用性待实编）':option.type==='label'?'工程标签':option.type==='citation'?'文献键':option.type==='file'?'工程文件':undefined}))};
  }],maxRenderedOptions:40})]:[]),
  EditorView.contentAttributes.of({'aria-label':'专业源码编辑器','spellcheck':'false'}),
  ...(matchMedia('(prefers-color-scheme: dark)').matches?[oneDark]:[]),
  keymap.of([indentWithTab,{key:'Mod-Enter',run:()=>{onCompile();return true}},{key:'Mod-s',run:()=>{onSave();return true}}]),
  EditorView.updateListener.of(update=>{
   if(update.docChanged){source.value=update.state.doc.toString();source.dispatchEvent(new Event('input',{bubbles:true}))}
   if(update.selectionSet||update.docChanged){const selection=update.state.selection.main;source.setSelectionRange(selection.from,selection.to,selection.anchor>selection.head?'backward':'forward')}
  })
 ]});
 view=new EditorView({state,parent});
 return {
  destroy(){view.destroy()},
  insertSnippet(id){const item=MATH_SNIPPETS.find(x=>x.id===id),selection=view.state.selection.main;if(!tex||!item||view.state.readOnly||view.composing||view.state.selection.ranges.length!==1||!selection.empty)return false;snippet(item.template)(view,{label:item.label},selection.from,selection.to);view.focus();return true},
  setBusy(busy){view.dispatch({effects:editable.reconfigure(access(busy)),annotations:Transaction.addToHistory.of(false)})},
  focusRange(from,to=from){view.dispatch({selection:{anchor:from,head:to},scrollIntoView:true});view.focus()},
  openDiagnostics(){if(!lintTex)return false;forceLinting(view);return openLintPanel(view)},
  focus(){view.focus()},
  line(){return view.state.doc.lineAt(view.state.selection.main.head).number}
 };
}
