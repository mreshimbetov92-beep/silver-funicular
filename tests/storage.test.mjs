import assert from 'node:assert/strict';
import {mkdtemp,rm,stat,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import Libsql from 'libsql';
import {databaseConfig,openDatabase} from '../lib/database.mjs';
import {sqliteSnapshot,compareDatabases} from '../lib/storage-verification.mjs';

const dir=await mkdtemp(join(tmpdir(),'idrok-storage-'));let source,copy,remote;
try{
 const env={TURSO_DATABASE_URL:'libsql://idrok-test-example.turso.io',TURSO_AUTH_TOKEN:'disposable-placeholder'};
 for(const config of [
  {IDROK_REQUIRE_REMOTE_DB:'1'}, {TURSO_AUTH_TOKEN:'x'}, {TURSO_DATABASE_URL:env.TURSO_DATABASE_URL},
  {...env,TURSO_DATABASE_URL:'http://example.turso.io'}, {...env,TURSO_DATABASE_URL:'file:local.db'},
  {...env,TURSO_DATABASE_URL:'libsql://example.turso.io.attacker.invalid'},
  {...env,TURSO_DATABASE_URL:'libsql://user:password@example.turso.io'},
  {...env,TURSO_DATABASE_URL:'libsql://example.turso.io?authToken=secret'},
 ])assert.throws(()=>databaseConfig(config));
 assert.equal(databaseConfig(env).kind,'turso');
 assert.equal(databaseConfig({IDROK_DATA_DIR:dir}).kind,'sqlite');
 let opened;
 class FailedRemote{constructor(url,options){opened={url,options};throw new Error('Network unavailable')}}
 assert.throws(()=>openDatabase({...env,IDROK_DATA_DIR:join(dir,'must-not-exist')},{RemoteDatabase:FailedRemote}),/Network/);
 assert.equal(opened.url,env.TURSO_DATABASE_URL);assert.equal(opened.options.authToken,env.TURSO_AUTH_TOKEN);
 await assert.rejects(stat(join(dir,'must-not-exist')),e=>e.code==='ENOENT');

 const path=join(dir,'source.sqlite'),snapshot=join(dir,'snapshot.sqlite');
 source=new DatabaseSync(path);source.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; PRAGMA foreign_keys=ON; CREATE TABLE users(id TEXT PRIMARY KEY,password TEXT NOT NULL,role TEXT NOT NULL); CREATE TABLE files(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),bytes BLOB NOT NULL);');
 source.prepare('INSERT INTO users VALUES(?,?,?)').run('student','disposable-hash','student');
 source.prepare('INSERT INTO users VALUES(?,?,?)').run('teacher','other-disposable-hash','teacher');
 source.exec('CREATE TABLE assignments(student TEXT REFERENCES users(id),teacher TEXT REFERENCES users(id),PRIMARY KEY(student));');
 source.prepare('INSERT INTO assignments VALUES(?,?)').run('student','teacher');
 const pdf=Buffer.concat([Buffer.from('%PDF-1.4\n'),Buffer.alloc(1500000,7)]);
 source.prepare('INSERT INTO files VALUES(?,?,?)').run('pdf','student',pdf);
 // Snapshot while the source is open with data still in WAL. Do not just copy .sqlite.
 await sqliteSnapshot(path,snapshot);
 assert.equal((await stat(snapshot)).mode&0o777,0o600);
 copy=new DatabaseSync(snapshot,{readOnly:true});
 assert(compareDatabases(source,copy).every(t=>t.match));
 assert.deepEqual(Buffer.from(copy.prepare('SELECT bytes FROM files').get().bytes),pdf);
 const before=await readFile(snapshot);await assert.rejects(sqliteSnapshot(path,snapshot),e=>e.code==='EEXIST');
 assert.deepEqual(await readFile(snapshot),before);
 copy.close();copy=undefined;
 // The same snapshot opens under the exact production libSQL native driver.
 remote=new Libsql(snapshot);assert(compareDatabases(source,remote).every(t=>t.match));
 remote.prepare('UPDATE files SET bytes=? WHERE id=?').run(Buffer.from('changed'),'pdf');
 assert.equal(compareDatabases(source,remote).find(t=>t.table==='files').match,false);
 assert.equal(source.prepare('SELECT length(bytes) n FROM files').get().n,pdf.length);
 remote.prepare('DELETE FROM assignments').run();
 assert.equal(compareDatabases(source,remote).find(t=>t.table==='assignments').match,false);
 console.log('PASS storage: strict credentials/URL validation, no local fallback, WAL snapshot, no overwrite, 0600 permissions, PDF/hash/role/assignment preservation, native libSQL compatibility and mismatch detection. Cloud connectivity requires a configured Turso account.');
}finally{source?.close();copy?.close();remote?.close();await rm(dir,{recursive:true,force:true})}
