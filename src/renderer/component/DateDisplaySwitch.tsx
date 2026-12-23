import { type ReactElement } from 'react';
import { Select, Tooltip } from 'antd';
import { styled } from 'styled-components';
import { DateDisplay } from '../../configuration/dateDisplay';
import { useDateDisplay } from '../../contexts/DateDisplayContext';
import { useTranslation } from '../../i18n';
import { FieldKind, type ResultField } from '../../sql/resultField';
import {
  fontSize,
  foreground,
  mutedForeground,
  selection,
  size,
  space,
} from '../theme';
import type { DateDisplaySegment } from '../utils/dateZones';

const Switch = styled.div`
  display: flex;
  flex: none;
  align-items: center;
  gap: ${space.sm};
`;

const Label = styled.span`
  font-size: ${fontSize.sm};
  color: ${mutedForeground};
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

// the look of the view switch beside it (`RegionSegmented`): a segment framed by two hairlines,
// muted small text that brightens on hover; antd's `:where(…)` rules have no specificity
const ZoneSelect = styled(Select)`
  && {
    height: calc(${size.segment} + 2px);
    border-color: ${selection};
    font-size: ${fontSize.sm};
    color: ${mutedForeground};
  }

  &&:hover {
    color: ${foreground};
  }
` as unknown as typeof Select;

/** a zone in the caps of the header's switches */
const Option = styled.span`
  text-transform: uppercase;
  letter-spacing: 0.06em;
`;

// an IANA name keeps its case in the switch's caps: `Europe/Paris`
const ZoneName = styled.span`
  text-transform: none;
  letter-spacing: normal;
`;

/**
 * The zone a result's date-times are shown in, picked in a select at the left of the view switch.
 * Nothing when no column holds a date-time, or when every zone is the same one.
 */
export default function DateDisplaySwitch({
  fields,
}: {
  fields: ReadonlyArray<ResultField>;
}): ReactElement | null {
  const { t } = useTranslation();
  const { display, segments, serverZone, setDisplay } = useDateDisplay();

  // UTC and local time take a zoneless date-time in the server's zone, and say so
  const tooltipOf = (segment: DateDisplaySegment) => {
    if (segment.disabled) {
      return t('dateDisplay.unresolved', { zone: serverZone?.label });
    }

    return segment.display === DateDisplay.Server
      ? undefined
      : t('dateDisplay.assumed', { zone: serverZone?.label });
  };

  if (
    segments.length < 2 ||
    !fields.some((field) => field.kind === FieldKind.DateTime)
  ) {
    return null;
  }

  return (
    <Switch>
      <Label>{t('dateDisplay.label')}</Label>
      <ZoneSelect<DateDisplay>
        size="small"
        popupMatchSelectWidth={false}
        // the entries of the header's menus (`menuEntry`)
        styles={{ popup: { listItem: { fontSize: fontSize.sm } } }}
        aria-label={t('dateDisplay.label')}
        value={display}
        // the setter crosses IPC: the option holds a React element, which cannot be cloned
        onChange={(picked) => setDisplay(picked)}
        options={segments.map((segment) => ({
          value: segment.display,
          // the zone shown says it too, the select closed
          label: (
            <Tooltip title={tooltipOf(segment)} placement="left">
              <Option>
                {t('dateDisplay.option', { display: segment.display })}
                {segment.zoneLabel !== null && (
                  <ZoneName> · {segment.zoneLabel}</ZoneName>
                )}
              </Option>
            </Tooltip>
          ),
          disabled: segment.disabled,
        }))}
      />
    </Switch>
  );
}
