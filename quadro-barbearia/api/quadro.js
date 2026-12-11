import worker from '../dist/server/index.js';
import { connectLibsql } from '../server/libsql.mjs';

let database;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const endpoint = url.pathname === '/api/quadro'
      ? url.searchParams.get('__quadro_endpoint')
      : url.pathname.slice('/api/'.length);
    if (!endpoint || !/^[a-z-]+$/.test(endpoint) || endpoint === 'quadro') {
      return Response.json({ error: 'Recurso indisponível.' }, { status: 404 });
    }
    url.pathname = '/api/' + endpoint;
    url.searchParams.delete('__quadro_endpoint');

    const headers = new Headers(request.headers);
    headers.delete('oai-authenticated-user-email');
    headers.delete('cf-connecting-ip');
    const ip = headers.get('x-vercel-forwarded-for');
    if (ip) headers.set('cf-connecting-ip', ip.split(',')[0].trim());

    try {
      database ??= connectLibsql({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN,
      });
      return await worker.fetch(new Request(url, new Request(request, { headers })), database);
    } catch (err) {
      console.error('Falha ao acessar a API da barbearia:', err?.code || err?.name);
      return Response.json({ error: 'Serviço temporariamente indisponível.' }, { status: 503 });
    }
  },
};
