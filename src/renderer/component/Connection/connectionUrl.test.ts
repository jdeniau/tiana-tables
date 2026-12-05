import { describe, expect, test } from 'vitest';
import { DatabaseEngine } from '../../../sql/engine';
import { SslMode } from '../../../sql/sslMode';
import { connectionFromUrl, parseConnectionUrl } from './connectionUrl';

describe('parseConnectionUrl', () => {
  test('reads every field of a PostgreSQL URL, decoded', () => {
    expect(
      parseConnectionUrl(
        'postgres://le%20fil:s%40cret@db.lefil.internal:5433/le%20fil?sslmode=require'
      )
    ).toEqual({
      engine: DatabaseEngine.PostgreSQL,
      host: 'db.lefil.internal',
      port: 5433,
      user: 'le fil',
      password: 's@cret',
      database: 'le fil',
      ssl: SslMode.Require,
    });
  });

  test('leaves out what the URL does not hold', () => {
    expect(parseConnectionUrl('postgresql://localhost')).toEqual({
      engine: DatabaseEngine.PostgreSQL,
      host: 'localhost',
    });
  });

  test('reads a MariaDB URL as MySQL, without the database it names', () => {
    expect(
      parseConnectionUrl(
        'mariadb://root@[::1]:3307/tiana_dev?ssl-mode=VERIFY_IDENTITY'
      )
    ).toEqual({
      engine: DatabaseEngine.MySQL,
      host: '::1',
      port: 3307,
      user: 'root',
      ssl: SslMode.VerifyFull,
    });
  });

  test.each([
    ['mysql://h?ssl-mode=DISABLED', SslMode.Disable],
    ['mysql://h?ssl-mode=required', SslMode.Require],
    ['postgres://h?sslmode=disable', SslMode.Disable],
    ['postgres://h?sslmode=verify-full', SslMode.VerifyFull],
  ])('reads the SSL mode of %s', (text, ssl) => {
    expect(parseConnectionUrl(text)?.ssl).toBe(ssl);
  });

  test.each([
    // no exact equivalent: `prefer` falls back to the clear, `verify-ca` checks no name
    'postgres://h?sslmode=prefer',
    'postgres://h?sslmode=verify-ca',
    'mysql://h?ssl-mode=PREFERRED',
    // each engine reads its own parameter only
    'mysql://h?sslmode=require',
    'postgres://h?ssl-mode=REQUIRED',
    'postgres://h?sslmode=constructor',
  ])('leaves the SSL mode alone on %s', (text) => {
    expect(parseConnectionUrl(text)).not.toHaveProperty('ssl');
  });

  test.each([
    '',
    'db.lefil.internal',
    'localhost:5432',
    'https://db.lefil.internal',
    'redis://localhost:6379',
    'sqlite:///home/me/le-fil.db',
    // no host
    'postgres:///le_fil',
    'postgres://lefil@/le_fil',
    'postgres:le_fil',
    'postgres://db.lefil.internal:99999',
    // a `%` that starts no escape
    'postgres://lefil:100%@db.lefil.internal',
  ])('recognises no connection in %j', (text) => {
    expect(parseConnectionUrl(text)).toBeNull();
  });
});

describe('connectionFromUrl', () => {
  test('keeps what the URL holds', () => {
    expect(
      connectionFromUrl(
        {
          engine: DatabaseEngine.PostgreSQL,
          host: 'db.example',
          port: 5433,
          user: 'app',
          password: 's@cret',
          database: 'shop',
          ssl: SslMode.Require,
        },
        { name: 'shop', group: 'Client A' }
      )
    ).toEqual({
      name: 'shop',
      group: 'Client A',
      engine: DatabaseEngine.PostgreSQL,
      host: 'db.example',
      port: 5433,
      user: 'app',
      password: 's@cret',
      database: 'shop',
      ssl: SslMode.Require,
    });
  });

  test('takes what it leaves out from the engine, in the clear', () => {
    expect(
      connectionFromUrl(
        { engine: DatabaseEngine.PostgreSQL, host: 'localhost' },
        { name: 'local' }
      )
    ).toEqual({
      name: 'local',
      engine: DatabaseEngine.PostgreSQL,
      host: 'localhost',
      port: 5432,
      user: 'postgres',
      password: '',
      database: 'postgres',
      ssl: SslMode.Disable,
    });
  });

  test('names no database on MySQL', () => {
    expect(
      connectionFromUrl(
        { engine: DatabaseEngine.MySQL, host: 'localhost' },
        { name: 'local' }
      )
    ).toEqual({
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'localhost',
      port: 3306,
      user: 'root',
      password: '',
      ssl: SslMode.Disable,
    });
  });
});
