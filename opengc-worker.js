importScripts('opengc-core.js');
self.onmessage=async e=>{
 try{
  const file=e.data;
  if(file.size>100e6)throw Error('Datei zu groß');
  let stream=file.stream();const sig=new Uint8Array(await file.slice(0,2).arrayBuffer());
  if(sig[0]===31&&sig[1]===139){if(typeof DecompressionStream!=='function')throw Error('Bitte die GZIP-Datei zunächst als JSON entpacken');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
  // Bounded decompression, no network and no execution of imported content.
  let size=0;const limited=stream.pipeThrough(new TransformStream({transform(chunk,controller){size+=chunk.byteLength;if(size>180e6)throw Error('Entpackte Datei zu groß');controller.enqueue(chunk);}}));
  const raw=JSON.parse(await new Response(limited).text());
  const db=raw.schema===GolfbagOpenGC.schema?raw:GolfbagOpenGC.build(raw);
  if(!GolfbagOpenGC.validate(db))throw Error('Ungültiger Katalog');
  // Serialized catalog exports include attribution on every row; internal storage links the original object via credit index.
  for(const c of db.courses)delete c.attribution;
  const compact=new Blob([JSON.stringify(db)],{type:'application/json'});
  const stored=typeof CompressionStream==='function'?await new Response(compact.stream().pipeThrough(new CompressionStream('gzip'))).blob():compact;
  self.postMessage({db,stored});
 }catch(err){self.postMessage({error:String(err.message||err)});}
};
