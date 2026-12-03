import { type ReactElement, useState } from 'react';
import { Button, Form, Input, Space } from 'antd';
import { useTranslation } from '../../../i18n';
import { type ConnectionUrlFields, parseConnectionUrl } from './connectionUrl';

/** the fields a URL can fill, in the order the form shows them */
const FIELD_LABELS = [
  ['host', 'connection.form.host.label'],
  ['port', 'connection.form.port.label'],
  ['user', 'connection.form.user.label'],
  ['password', 'connection.form.password.label'],
  ['database', 'connection.form.database.label'],
  ['ssl', 'connection.form.ssl.label'],
] as const;

/** A URL to fill the form from, never stored: emptied once it fills, so its password does not stay in view. */
export default function ConnectionUrlField({
  onFill,
}: {
  onFill: (fields: ConnectionUrlFields) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  // undefined until a fill is tried, null when the text held no URL
  const [filled, setFilled] = useState<ConnectionUrlFields | null>();

  const fill = (fields: ConnectionUrlFields | null): void => {
    setFilled(fields);

    if (fields) {
      onFill(fields);
      setText('');
    }
  };

  const help =
    filled === null
      ? t('connection.form.url.invalid')
      : filled &&
        t('connection.form.url.filled', {
          fields: [
            t('connection.engine.name', { engine: filled.engine }),
            ...FIELD_LABELS.filter(
              ([field]) => filled[field] !== undefined
            ).map(([, label]) => t(label)),
          ].join(', '),
        });

  return (
    <Form.Item
      help={help}
      validateStatus={filled === null ? 'error' : undefined}
      style={{ marginBottom: 0 }}
    >
      <Space.Compact block>
        <Input
          aria-label={t('connection.form.url.label')}
          placeholder={t('connection.form.url.placeholder')}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFilled(undefined);
          }}
          // a pasted URL fills at once, other text is pasted as usual
          onPaste={(event) => {
            const fields = parseConnectionUrl(
              event.clipboardData.getData('text')
            );

            if (fields) {
              event.preventDefault();
              fill(fields);
            }
          }}
          onPressEnter={(event) => {
            // Enter fills here, it does not submit the form
            event.preventDefault();
            fill(parseConnectionUrl(text));
          }}
        />

        <Button onClick={() => fill(parseConnectionUrl(text))}>
          {t('connection.form.url.fill')}
        </Button>
      </Space.Compact>
    </Form.Item>
  );
}
