// Shared, side-effect-free OAuth callback route recognition. Not authentication.
export const GOOGLE_CALLBACK='https://rhmath.pages.dev/api/auth/google/callback';
const SITE=new URL(GOOGLE_CALLBACK).origin,CALLBACK=new URL(GOOGLE_CALLBACK).pathname;
export function isGoogleCallbackNavigation(request,env={}){
 const u=new URL(request.url);
 return env.RUOSHUI_GOOGLE_LOGIN==='1'&&u.origin===SITE&&u.pathname===CALLBACK&&request.method==='GET'&&request.headers.get('Origin')===null&&request.headers.get('Sec-Fetch-Mode')==='navigate'&&request.headers.get('Sec-Fetch-Dest')==='document'&&['cross-site','same-origin','none'].includes(request.headers.get('Sec-Fetch-Site'));
}
