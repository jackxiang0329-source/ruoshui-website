// Pure shared directory matching. Never persist or send query text.
export const normalizeDirectoryText=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
export function directoryTerms(query){
 return [...new Set(normalizeDirectoryText(String(query??'').slice(0,160)).split(/\s+/u).filter(Boolean))];
}
