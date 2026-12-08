import { ReactElement, WheelEvent, useEffect, useRef } from 'react';
import { useMatch, useParams } from 'react-router-dom';
import { styled } from 'styled-components';
import { useOpenTablesContext } from '../../contexts/OpenTablesContext';
import { useTranslation } from '../../i18n';
import { commentForeground, size, space } from '../theme';
import { KeyboardShortcutTooltip, ShortcutModifier } from './KeyboardShortcut';
import { TabStrip, TabStripClosableLink, TabStripLink } from './Style/TabStrip';

/**
 * The open tables, over the whole content panel: they belong to the workspace, so Data and Structure share them.
 * The way to the SQL page sits at its end, so the row stays with no table open.
 */
const Bar = styled.div`
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: ${space.lg};
  height: ${size.regionHeader};
  padding: 0 ${space.md};
  border-bottom: 1px solid ${commentForeground};
`;

/** the way to the SQL page keeps its width, the open tables shrink and scroll beside it */
const SqlStrip = styled(TabStrip)`
  flex: none;

  /* a lone item that never shrinks needs no floor, and ends flush with the bar's padding */
  && > :first-child {
    min-width: 0;
    padding-inline: ${space.md} 0;
  }
`;

export default function TableTabs(): ReactElement {
  const { t } = useTranslation();
  const { tabs, memoriseTable, closeTable } = useOpenTablesContext();
  const { connectionSlug, databaseName, tableName } = useParams();
  const activeTab = useRef<HTMLDivElement>(null);
  const onSqlPage =
    useMatch('/connections/:connectionSlug/:databaseName/sql') !== null;

  // a tab reached from the table list or a foreign key may sit outside the scrolled run
  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tableName]);

  // A mouse has one wheel, and it turns the wrong way for a run of tabs: its vertical notches scroll it sideways.
  // A trackpad's own horizontal gesture arrives as `deltaX`, and is left to the browser.
  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    const strip = event.currentTarget;

    if (!event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      return;
    }

    strip.scrollLeft += event.deltaY;
  };

  return (
    <Bar>
      <TabStrip $scroll onWheel={handleWheel}>
        {tabs.map((tab) => {
          const active = tab.name === tableName;

          return (
            <TabStripClosableLink
              key={tab.name}
              ref={active ? activeTab : undefined}
              active={active}
              preview={tab.preview}
              title={tab.name}
              to={`/connections/${connectionSlug}/${databaseName}/tables/${tab.name}`}
              onDoubleClick={() => memoriseTable(tab.name)}
              onClose={() => closeTable(tab.name)}
              closeLabel={t('tableTabs.close')}
            >
              {tab.name}
            </TabStripClosableLink>
          );
        })}
      </TabStrip>

      <SqlStrip $caps>
        <KeyboardShortcutTooltip
          modifier={ShortcutModifier.CmdOrCtrl}
          pressedKey="t"
        >
          <TabStripLink
            active={onSqlPage}
            plain
            to={`/connections/${connectionSlug}/${databaseName}/sql`}
          >
            {t('sqlPanel.callerButton')}
          </TabStripLink>
        </KeyboardShortcutTooltip>
      </SqlStrip>
    </Bar>
  );
}
