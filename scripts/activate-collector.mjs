import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {protectSecret,unprotectSecret} from './windows-secret.mjs';
const directory=process.argv[2];
if(!directory)throw Error('Falta el directorio privado del recolector.');
const config=JSON.parse(await fs.readFile(path.join(directory,'registration.json'),'utf8'));
const file=path.join(directory,'credential.dpapi'),bootstrap=path.join(directory,'bootstrap.dpapi');
let token;
try{token=unprotectSecret(await fs.readFile(file,'utf8'));}
catch(error){
 try{token=unprotectSecret(await fs.readFile(bootstrap,'utf8'),{machine:true});}
 catch{throw Error('No se pudo activar la credencial con este usuario de Windows.');}
 if(crypto.createHash('sha256').update(token).digest('hex')!==config.tokenHash)throw Error('La credencial no coincide con la configurada en Render.');
 await fs.writeFile(file,protectSecret(token),{flag:'wx'});
}
if(crypto.createHash('sha256').update(token).digest('hex')!==config.tokenHash)throw Error('La credencial no coincide con la configurada en Render.');
await fs.unlink(bootstrap).catch(e=>{if(e.code!=='ENOENT')throw e;});
console.log('Credencial del recolector protegida para el usuario actual de Windows.');
