import path from 'node:path';
import { createDatabase } from './db';

const targetPath = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(__dirname, '..', 'data', 'el-shaddai.db');

const database = createDatabase(targetPath, true);
const snapshot = database.getStudioSnapshot();

console.log(`SQLite inicializada en: ${targetPath}`);
console.log(
  `Resumen seed -> Biblias: ${snapshot.bibles.length}, Himnos: ${snapshot.hymns.length}, Escenas: ${snapshot.scenes.length}, Lower Thirds: ${snapshot.lowerThirds.length}, Destinos RTMP: ${snapshot.streamTargets.length}`
);

database.close();
