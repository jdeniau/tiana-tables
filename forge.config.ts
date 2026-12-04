import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
// import { MakerDMG } from '@electron-forge/maker-dmg';
import { VitePlugin } from '@electron-forge/plugin-vite';
import invariant from 'tiny-invariant';
import { execFileSync } from 'node:child_process';

const isStartScript = process.argv[1].includes('electron-forge-start');
const willSign = !isStartScript;
const isMac = process.platform === 'darwin';

/** The sample database the app offers to explore, read by `src/main-process/sampleDatabase.ts`. */
const SAMPLE_DATABASE = 'build/sample/le-fil.sqlite';

function requireAppleEnvSignString(
  value: string | undefined,
  envVariableName: string
): string {
  if (!isMac) {
    // do not care about thoses values when not signing, as we are not on a mac
    return '';
  }

  if (willSign) {
    invariant(value, `"${envVariableName}" environment variable is required`);
  }

  return (
    value ??
    // do not care about thoses values when not signing, ie. with `yarn start`
    ''
  );
}

const config: ForgeConfig = {
  packagerConfig: {
    executableName: 'tiana-tables',
    extraResource: [SAMPLE_DATABASE],
    icon: 'images/icons/icon',
    quiet: false,
    osxSign: {
      identity: requireAppleEnvSignString(
        process.env.APPLE_SIGN_ID,
        'APPLE_SIGN_ID'
      ), // TODO :Do we need to pass this ? It "should" be handled automatically by osx-sign
      // provisioningProfile: 'path/to/provisioningProfile', probably need that on CI
    }, // object must exist even if empty
    osxNotarize: {
      // option 1
      appleId: requireAppleEnvSignString(process.env.APPLE_ID, 'APPLE_ID'),
      appleIdPassword: requireAppleEnvSignString(
        process.env.APPLE_APP_PASSWORD,
        'APPLE_APP_PASSWORD'
      ),
      teamId: requireAppleEnvSignString(
        process.env.APPLE_TEAM_ID,
        'APPLE_TEAM_ID'
      ),
    },
  },
  rebuildConfig: {},
  hooks: {
    // built from the development fixtures, without their verification tables: a third of a second
    generateAssets: async () => {
      execFileSync(
        process.execPath,
        ['dev/fixtures/sqlite/load.mjs', '--sample'],
        {
          env: { ...process.env, TIANA_DEV_FILE: SAMPLE_DATABASE },
          stdio: 'inherit',
        }
      );
    },
  },
  makers: [
    new MakerSquirrel({
      setupIcon: 'images/icons/icon.ico',
    }),
    new MakerZIP({}, ['darwin']),
    new MakerRpm({
      options: {
        icon: 'images/icons/icon.png',
      },
    }),
    new MakerDeb({
      options: {
        icon: 'images/icons/icon.png',
      },
    }),
    // new MakerDMG({}),
  ],
  publishers: [
    {
      name: '@electron-forge/publisher-github',
      config: {
        repository: {
          owner: 'jdeniau',
          name: 'tiana-tables',
        },
        prerelease: true,
        draft: true,
      },
    },
  ],
  plugins: [
    new VitePlugin({
      // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
      // If you are familiar with Vite configuration, it will look really familiar.
      build: [
        {
          // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
          entry: 'src/main.ts',
          config: 'vite.main.config.ts',
        },
        {
          entry: 'src/preload.ts',
          config: 'vite.preload.config.ts',
        },
        {
          // the program `ssh` runs to ask the user (SSH_ASKPASS), built beside `main.cjs` as `askpass.cjs`
          entry: 'src/ssh/askpass/askpass.ts',
          config: 'vite.main.config.ts',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
  ],
};

export default config;
