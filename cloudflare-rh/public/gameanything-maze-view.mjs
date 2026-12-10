import {validateGrid,mountGrid,standaloneGrid} from './gameanything-grid.mjs';
import {mountExplore,standaloneExplore} from './gameanything-explore.mjs';
export function mazePresentation(mode){
 if(mode==='planar')return {label:'2D 俯视',suffix:'maze',mount:mountGrid,standalone:standaloneGrid};
 if(mode==='first-person')return {label:'第一人称 2.5D',suffix:'explore',mount:mountExplore,standalone:standaloneExplore};
 throw Error('未知迷宫展示模式');
}
export function previewMaze(root,raw,mode){const map=validateGrid(raw),view=mazePresentation(mode);view.mount(root,map);return view.label}
export function exportMaze(raw,mode){const map=validateGrid(raw),view=mazePresentation(mode);return {name:'ruoshui-'+view.suffix+'.html',html:view.standalone(map)}}
