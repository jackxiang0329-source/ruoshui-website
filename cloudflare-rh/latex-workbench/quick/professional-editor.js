// Use the already locked upstream CodeMirror packages. Keep the textarea as the canonical
// source for existing persistence/compile code and as a fallback if the optional chunk fails.
import {EditorState,Compartment,Transaction} from '@codemirror/state';
import {EditorView,keymap} from '@codemirror/view';
import {basicSetup} from 'codemirror';
import {indentWithTab} from '@codemirror/commands';
import {latex} from 'codemirror-lang-latex';
import {bibtex} from 'codemirror-lang-bib';
import {oneDark} from '@codemirror/theme-one-dark';
export function createProfessionalEditor({parent,source,path,onCompile,onSave}){
 const editable=new Compartment();
 const lang=/\.(tex|ltx|cls|sty|tikz)$/i.test(path)?latex():/\.bib$/i.test(path)?bibtex():[];
 let view;
 const access=busy=>[EditorView.editable.of(!busy),EditorState.readOnly.of(busy)];
 const anchor=source.selectionDirection==='backward'?source.selectionEnd:source.selectionStart,head=source.selectionDirection==='backward'?source.selectionStart:source.selectionEnd;
 const state=EditorState.create({doc:source.value,selection:{anchor,head},extensions:[
  basicSetup,lang,EditorView.lineWrapping,editable.of(access(source.disabled)),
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
  setBusy(busy){view.dispatch({effects:editable.reconfigure(access(busy)),annotations:Transaction.addToHistory.of(false)})},
  focusRange(from,to=from){view.dispatch({selection:{anchor:from,head:to},scrollIntoView:true});view.focus()},
  focus(){view.focus()},
  line(){return view.state.doc.lineAt(view.state.selection.main.head).number}
 };
}
