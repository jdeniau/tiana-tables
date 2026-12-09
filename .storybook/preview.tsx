// first: Chromatic extracts the stories in a Chrome without Temporal
import 'temporal-polyfill/global';
import { type ReactNode, useEffect, useState } from 'react';
import '@fontsource/oswald/600.css';
import '@fontsource/syne-mono/400.css';
import type { Preview } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { action } from 'storybook/actions';
import { DEFAULT_LOCALE } from '../src/configuration/locale';
import { DEFAULT_THEME, THEME_LIST } from '../src/configuration/themes';
import { testables } from '../src/contexts/ConfigurationContext';
import { ThemeContextProvider } from '../src/contexts/ThemeContext';
import { changeLanguage } from '../src/i18n';
import { createQueryClient } from '../src/renderer/queryClient';
import { background } from '../src/renderer/theme';
import { STORY_CONNECTION } from './decorators/connectionDecorator';

const { ConfigurationContext } = testables;

/** A cache of its own for each story, as the app holds one for its whole life. */
function StoryQueryClient({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

const preview: Preview = {
  tags: ['autodocs'],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    backgrounds: {
      disabled: true,
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: 'todo',
    },
  },

  initialGlobals: {
    theme: DEFAULT_THEME.name,
    locale: DEFAULT_LOCALE,
  },

  globalTypes: {
    theme: {
      description: 'Global theme for components',
      toolbar: {
        // The label to show for this toolbar item
        title: 'Theme',
        icon: 'circlehollow',
        // Array of plain string values or MenuItem shape (see below)
        items: Object.keys(THEME_LIST),
        // Change title based on selected value
        dynamicTitle: true,
      },
    },
    locale: {
      description: 'Global locale for components',
      toolbar: {
        title: 'Locale',
        icon: 'globe',
        items: ['en', 'fr'],
        dynamicTitle: true,
      },
    },
  },
  decorators: [
    (Story, { globals: { theme, locale } }) => {
      useEffect(() => {
        changeLanguage(locale);
      }, [locale]);

      return (
        <ConfigurationContext
          // weirdly needed to force storybook to re-render
          key={theme}
          value={{
            configuration: {
              version: 1,
              theme,
              locale,
              connections: { [STORY_CONNECTION.slug]: STORY_CONNECTION },
            },
            changeLanguage: (newLocale) => {
              action('changeLanguage')(newLocale);
            },
            addConnectionToConfig: (connection) => {
              action('addConnectionToConfig')(connection);
            },
            setActiveDatabase: (connectionSlug, value) => {
              action('setActiveDatabase')(connectionSlug, value);
            },
            setActiveTable: (connectionSlug, database, tableName) => {
              action('setActiveTable')(connectionSlug, database, tableName);
            },
            editConnection: (name, connection) => {
              action('editConnection')(name, connection);
            },
            setDateDisplay: (dateDisplay) => {
              action('setDateDisplay')(dateDisplay);
            },
            setPanelSize: (panel, size) => {
              action('setPanelSize')(panel, size);
            },
          }}
        >
          <ThemeContextProvider>
            <StoryQueryClient>
              <Story />
            </StoryQueryClient>
          </ThemeContextProvider>
        </ConfigurationContext>
      );
    },
    // force storybook background to be the same as the theme
    (Story, { globals: { theme } }) => (
      <>
        <style>
          {`
.sb-show-main {
  background:  ${background({ theme: THEME_LIST[theme] })} !important;
  transition: background 0s;
}`}
        </style>
        <Story />
      </>
    ),
  ],
};

export default preview;
