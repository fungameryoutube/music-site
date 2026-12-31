import type {Catalog} from './music'

export type LyricCache=Record<string,string>

/** Catalog lists omit lyrics. Paint only text that this client has already loaded or just saved. */
export function paintLyrics(catalog:Catalog,cache:LyricCache):Catalog{
 return {...catalog,tracks:catalog.tracks.map(t=>cache[t.id]!=null?{...t,lyrics:cache[t.id]}:{...t,lyrics:t.lyrics||''})}
}

export function rememberLyrics(cache:LyricCache,rows:{id:string,lyrics:string}[]){
 for(const row of rows)cache[row.id]=row.lyrics||''
}

/** A catalog refresh after save must not put the previous cached text back on the track. */
export function rememberSavedLyrics(cache:LyricCache,id:string,lyrics:string){
 if(id)cache[id]=lyrics||''
}

export function forgetLyrics(cache:LyricCache,id:string){
 if(id)delete cache[id]
}

export function lyricsAlreadyLoaded(track?:{lyrics?:string,hasLyrics?:boolean}|null){
 return !!track?.lyrics||!track?.hasLyrics
}

export type LyricsLoadState={ready:boolean,failed:boolean}

/** A failed lyrics request must leave the editor unable to save. */
export function lyricsStateAfterLoad(ok:boolean):LyricsLoadState{
 return ok?{ready:true,failed:false}:{ready:false,failed:true}
}

export function canSaveEditedLyrics(state:LyricsLoadState){
 return state.ready&&!state.failed
}
