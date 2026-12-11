import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { connectLibsql } from '../server/libsql.mjs';

const email = process.argv[2]?.trim().toLowerCase();
const password = process.env.QUADRO_ADMIN_PASSWORD;
const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken || !email || email.length > 160 ||
    !/^\S+@\S+\.\S+$/.test(email) || !password ||
    password.length < 12 || password.length > 200) {
  throw new Error('Informe URL, token, e-mail válido e senha de 12 a 200 caracteres.');
}

const { client } = connectLibsql({ url, authToken });
try {
  await client.execute('CREATE TABLE IF NOT EXISTS quadro_migrations (name TEXT PRIMARY KEY)');
  const files = (await readdir('drizzle')).filter(name => name.endsWith('.sql')).sort();
  for (const name of files) {
    const exists = await client.execute({
      sql: 'SELECT name FROM quadro_migrations WHERE name = ?', args: [name],
    });
    if (exists.rows.length) continue;

    const source = await readFile('drizzle/' + name, 'utf8');
    const statements = source.split('--> statement-breakpoint').map(sql => sql.trim()).filter(Boolean);
    await client.batch([...statements, {
      sql: 'INSERT INTO quadro_migrations VALUES (?)', args: [name],
    }], 'write');
    console.log('Migração aplicada:', name);
  }

  const salt = randomBytes(20).toString('hex');
  const digest = pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  const result = await client.execute({
    sql: "INSERT INTO staff(email,salt,digest,role,barber) VALUES(?,?,?,'admin','') ON CONFLICT(email) DO NOTHING",
    args: [email, salt, digest],
  });
  console.log(result.rowsAffected ? 'Administrador cadastrado.' : 'Esta conta já existe. A senha foi preservada.');
} finally {
  client.close();
}
