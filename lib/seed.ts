export const demoAlbums=[
 ['После полуночи','Ночной рейс',2026,'blue',39.6,'[00:00.00]После полуночи\n[00:02.30]В проводах гудит проспект\n[00:06.20]Светофор меняет цвет\n[00:10.20]Нас везёт ночной маршрут\n[00:14.40]Там, где днём нас не найдут\n[00:19.00]За стеклом мелькают лица\n[00:23.00]Город снова не ложится\n[00:27.10]Пока спит последний двор\n[00:31.60]Мы с тобой на повтор\n[00:36.10]После полуночи'],
 ['Горизонт','До рассвета',2026,'cover0',29,'[00:00.00]До рассвета\n[00:04.60]Тени легли на ладони\n[00:09.10]Солнце тает в бетоне\n[00:14.00]Горизонт всё ближе\n[00:20.00]Слышишь?\n[00:24.50]Всё тише'],
 ['Холодный металл','Контур',2025,'cover1',28.35,''],
 ['Неоновый дождь','На скорости',2025,'cover2',31.63,''],
 ['Отголоски','Туман',2024,'cover3',22.6,'']
] as const
export async function initialize(db:D1Database){
 const row=await db.prepare("SELECT value FROM settings WHERE name='initialized'").first()
 if(row)return
 const batch:D1PreparedStatement[]=[]
 // Guard each statement in the same transaction so simultaneous first visits cannot re-seed deleted music.
 const guard=" WHERE NOT EXISTS (SELECT 1 FROM settings WHERE name='initialized')"
 demoAlbums.forEach(([album,song,year,art,len,lines],i)=>{
  const cover='/art/'+art+'.webp', artist='superstimer'
  batch.push(db.prepare("INSERT OR IGNORE INTO albums (id,title,artist,year,cover,background,created,demo) SELECT ?,?,?,?,?,?,?,1"+guard)
   .bind('release-'+i,album,artist,year,cover,i===0?'/art/night.webp':cover,100-i))
  batch.push(db.prepare("INSERT OR IGNORE INTO tracks (id,album,title,artist,duration,audio,cover,background,lyrics,created,demo) SELECT ?,?,?,?,?,?,'','',?,?,1"+guard)
   .bind('demo-'+i,'release-'+i,song,artist,len,'/sound/'+i+'.mp3',lines,100-i))
 })
 batch.push(db.prepare("INSERT INTO settings(name,value) SELECT 'lyricIndexRev','1' WHERE NOT EXISTS (SELECT 1 FROM settings WHERE name='initialized') ON CONFLICT(name) DO UPDATE SET value=CAST(CAST(settings.value AS INTEGER)+1 AS TEXT)"))
 batch.push(db.prepare("INSERT OR IGNORE INTO settings(name,value) VALUES ('initialized','1')"))
 await db.batch(batch)
}

