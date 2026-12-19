import path from 'node:path';
import { createDatabase } from './db';
import {
  importHymnsFromDirectory,
  importNviFromFile,
  importRvr1960FromFile,
} from './import-datasets';

const dataDir = path.resolve(__dirname, '..', 'data');
const dbPath = path.join(dataDir, 'el-shaddai.db');

const database = createDatabase(dbPath, true);
const rvrCount = importRvr1960FromFile(database.db, path.join(dataDir, 'rvr1960.json'));
const nviCount = importNviFromFile(database.db, path.join(dataDir, 'nvi.json'));
const hymnsCount = importHymnsFromDirectory(database.db, path.join(dataDir, 'himnario-raw'));

console.log(`Importación completada en ${dbPath}:`);
console.log(`- Versículos RVR1960 importados: ${rvrCount}`);
console.log(`- Versículos NVI importados: ${nviCount}`);
console.log(`- Himnos/Coros importados: ${hymnsCount}`);

database.close();
