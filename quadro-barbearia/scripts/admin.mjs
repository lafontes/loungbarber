import {randomBytes,pbkdf2Sync} from 'node:crypto';
import {connect} from './local-db.mjs';
const email=process.argv[2]?.trim().toLowerCase();
const password=process.env.QUADRO_ADMIN_PASSWORD;
if(!email?.includes('@')||!password||password.length<12)throw Error('Informe o e-mail e defina QUADRO_ADMIN_PASSWORD com pelo menos 12 caracteres.');
const {db}=connect('quadro.local.sqlite'),salt=randomBytes(20).toString('hex');
const digest=pbkdf2Sync(password,salt,100000,32,'sha256').toString('hex');
db.prepare("INSERT OR REPLACE INTO staff VALUES(?,?,?,'admin','')").run(email,salt,digest);
db.prepare('DELETE FROM sessions WHERE email=?').run(email);console.log('Administrador local configurado.');
