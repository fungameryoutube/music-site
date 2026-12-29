declare namespace Cloudflare {
  interface Env {
    MUSIC_OWNER?: string;
    MUSIC_ENROLL_HASH?: string;
    MUSIC_ARTIST_HASH?: string;
    MUSIC_PUBLIC?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
declare module '*.mp3?inline' {
 const src:string
 export default src
}
