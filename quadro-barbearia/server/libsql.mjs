import { createClient } from '@libsql/client';

export function connectLibsql(config) {
  const client = createClient(config);
  const wrap = ({ rows, rowsAffected }) => ({
    results: rows.map(row => ({ ...row })),
    meta: { changes: rowsAffected },
  });

  function prepare(sql, args = []) {
    const statement = { sql, args };
    const execute = async () => wrap(await client.execute(statement));
    return {
      statement,
      bind: (...values) => prepare(sql, values),
      run: execute,
      all: execute,
      first: async () => (await execute()).results[0] ?? null,
    };
  }

  return {
    client,
    DB: {
      prepare,
      async batch(statements) {
        return (await client.batch(statements.map(entry => entry.statement), 'write')).map(wrap);
      },
    },
  };
}
