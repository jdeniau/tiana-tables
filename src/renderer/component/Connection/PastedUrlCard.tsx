import type { JSX } from 'react';
import { AutoComplete, Flex, Form, Input } from 'antd';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import {
  accent,
  commentForeground,
  display,
  displayWeight,
  emphasisForeground,
  fontSize,
  foreground,
  space,
} from '../../theme';
import { ActionButton } from '../Style/ActionButton';
import { RegionMeta } from '../Style/Region';
import EngineIcon from './EngineIcon';
import { addressOf } from './addressOf';
import { groupNames } from './connectionGroups';
import { type ConnectionUrlFields, connectionFromUrl } from './connectionUrl';
import { useAddConnection } from './useAddConnection';

/** What the create route reads from the location's state: never the query, which would show the password. */
export interface PastedUrlState {
  url: string;
}

const Card = styled.article`
  display: flex;
  flex-direction: column;
  gap: ${space.md};
  padding: ${space.lg};
  border: 1px solid ${commentForeground};
  border-top: ${space.xs} solid ${accent};
`;

const Title = styled.h2`
  display: flex;
  align-items: center;
  gap: ${space.sm};
  margin: 0;
  font-family: ${display};
  font-weight: ${displayWeight};
  font-size: ${fontSize.lg};
  color: ${emphasisForeground};
`;

/** the grid spaces the fields, which drop their own margin */
const ITEM = { marginBottom: 0 } as const;

const Fields = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: ${space.md};
  margin-bottom: ${space.lg};
`;

const FormLink = styled(Link)`
  color: ${commentForeground};
  text-decoration: none;

  &:hover {
    color: ${foreground};
    text-decoration: none;
  }
`;

interface Props {
  /** the URL as pasted, handed on to the form */
  url: string;
  fields: ConnectionUrlFields;
}

interface Values {
  name: string;
  group?: string;
  password?: string;
}

/** A connection URL pasted in the filter: named, then saved and opened in one go. */
export default function PastedUrlCard({ url, fields }: Props): JSX.Element {
  const { t } = useTranslation();
  const { configuration } = useConfiguration();
  const addConnection = useAddConnection();
  const state: PastedUrlState = { url };

  const handleFinish = ({ name, group, password }: Values): void => {
    addConnection(
      connectionFromUrl(
        { ...fields, ...(password && { password }) },
        { name: name.trim(), group: group?.trim() || undefined }
      )
    );
  };

  return (
    <Card aria-label={t('connection.pasted.title')}>
      <Title>
        <EngineIcon engine={fields.engine} />
        {t('connection.pasted.title')}
      </Title>
      <RegionMeta>
        {addressOf(connectionFromUrl(fields, { name: '' }))}
      </RegionMeta>

      <Form<Values>
        layout="vertical"
        requiredMark={false}
        initialValues={{ name: fields.host }}
        onFinish={handleFinish}
      >
        <Fields>
          <Form.Item
            name="name"
            label={t('connection.form.name.label')}
            rules={[{ required: true, whitespace: true }]}
            style={ITEM}
          >
            <Input />
          </Form.Item>

          <Form.Item
            name="group"
            label={t('connection.form.group.label')}
            style={ITEM}
          >
            <AutoComplete
              allowClear
              placeholder={t('connection.form.group.placeholder')}
              options={groupNames(Object.values(configuration.connections)).map(
                (value) => ({ value })
              )}
            />
          </Form.Item>

          {fields.password === undefined && (
            <Form.Item
              name="password"
              label={t('connection.form.password.label')}
              style={ITEM}
            >
              <Input.Password
                placeholder={t('connection.pasted.passwordMissing')}
              />
            </Form.Item>
          )}
        </Fields>

        <Flex justify="space-between" align="center" gap={space.md} wrap>
          <FormLink to="/connect/create" state={state}>
            {t('connection.pasted.complete')}
          </FormLink>
          <ActionButton htmlType="submit">
            {t('connection.form.action.saveAndConnect')}
          </ActionButton>
        </Flex>
      </Form>
    </Card>
  );
}
