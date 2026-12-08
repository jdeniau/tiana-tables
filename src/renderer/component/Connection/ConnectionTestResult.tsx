import { Typography } from 'antd';
import { styled } from 'styled-components';
import { useTranslation } from '../../../i18n';
import { isConnectionError } from '../../../sql/connectionError';
import { isErrorLike } from '../../../sql/errorSerializer';
import { RegionDetail } from '../Style/Region';
import {
  type ConnectionTestOutcome,
  ConnectionTestStatus,
} from './useConnectionTest';

/** Mounted empty, so that a screen reader announces what fills it. */
const Live = styled.div`
  flex: 1;
  min-width: 0;
`;

type Props = { outcome: ConnectionTestOutcome };

/** What the last test of the form's connection answered: why it failed, in the words of the connection failure page. */
export default function ConnectionTestResult({ outcome }: Props) {
  return (
    <Live role="status">
      <Outcome outcome={outcome} />
    </Live>
  );
}

function Outcome({ outcome }: Props) {
  const { t } = useTranslation();

  switch (outcome.status) {
    case ConnectionTestStatus.Succeeded:
      return (
        <Typography.Text type="success">
          {t('connection.form.test.succeeded')}
        </Typography.Text>
      );

    case ConnectionTestStatus.Failed: {
      const { error } = outcome;

      if (!isConnectionError(error)) {
        return (
          <Typography.Text type="danger">
            {isErrorLike(error) ? error.message : String(error)}
          </Typography.Text>
        );
      }

      return (
        <>
          <Typography.Text type="danger">
            {t('connection.failed.reason', {
              reason: error.reason,
              seconds: Math.round(error.timeoutMs / 1000),
            })}
          </Typography.Text>
          <RegionDetail>{error.message}</RegionDetail>
        </>
      );
    }

    default:
      return null;
  }
}
