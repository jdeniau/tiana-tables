import { useState } from 'react';
import {
  AutoComplete,
  Button,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Segmented,
  Space,
  Typography,
} from 'antd';
import type { TFunction } from 'i18next';
import { useNavigate } from 'react-router';
import { styled } from 'styled-components';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import { DatabaseEngine, isFileEngine, opensFile } from '../../../sql/engine';
import { SslMode } from '../../../sql/sslMode';
import type {
  ConnectionObjectWithoutSlug,
  FileConnection,
  ServerConnection,
} from '../../../sql/types';
import type { SshTunnel } from '../../../ssh/types';
import { commentForeground, fontSize, foreground, space } from '../../theme';
import { ActionButton } from '../Style/ActionButton';
import {
  RegionBody,
  RegionHeader,
  RegionName,
  WideFramedRegion,
} from '../Style/Region';
import ConnectionColorField from './ConnectionColorField';
import ConnectionTestResult from './ConnectionTestResult';
import ConnectionUrlField from './ConnectionUrlField';
import { EngineLogo } from './EngineIcon';
import { groupNames } from './connectionGroups';
import { type ConnectionUrlFields, connectionFromUrl } from './connectionUrl';
import { DEFAULT_POSTGRES_DATABASE, SERVER_DEFAULTS } from './serverDefaults';
import { useAddConnection } from './useAddConnection';
import { useConnectionDeletion } from './useConnectionDeletion';
import { ConnectionTestStatus, useConnectionTest } from './useConnectionTest';

type Props = {
  connection?: EncryptedConnectionObject;
  /** the group a new connection starts in, when it was added from that group */
  group?: string;
  /** the URL a new connection starts from, when one was pasted on the home page */
  url?: ConnectionUrlFields;
  /** the engine a new connection starts on, when one was picked on the home page */
  engine?: DatabaseEngine;
};

function getSubmitButtonLabel(
  t: TFunction,
  connection: EncryptedConnectionObject | undefined
): string {
  if (connection) {
    return t('save');
  }

  return t('connection.form.action.saveAndConnect');
}

/** labels read as meta text: caps, like the column heads */
const LABEL = { letterSpacing: '0.1em', textTransform: 'uppercase' } as const;

/** the groups own the spacing, so an item drops its own bottom margin */
const ITEM = { marginBottom: 0 } as const;
const PORT = { ...ITEM, width: 96 } as const;

/** The form's bands, one under the other, a rule between two. */
const Bands = styled.div`
  > * + * {
    border-top: 1px solid ${commentForeground};
  }
`;

const Band = styled.div`
  padding: ${space.lg};
`;

/** What the connection is called, where it is listed, and how the frame marks it. */
const IdentityBand = styled(Band)`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: ${space.xl};
`;

/** The server and the network side by side, or the file alone across the form. */
const Columns = styled.div`
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);

  > * + * {
    border-left: 1px solid ${commentForeground};
  }
`;

const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.sm};
  padding: ${space.lg};
`;

/** a column's name, in the caps of the labels and the colour of body text */
const ColumnName = styled.h3`
  margin: 0;
  font-size: ${fontSize.sm};
  font-weight: inherit;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${foreground};
`;

/** How the server is reached: the SSH fields are only mounted, and so only submitted, through a tunnel. */
enum Route {
  Direct = 'direct',
  Ssh = 'ssh',
}

/** Every field the form can show: only those mounted for the chosen engine are submitted. */
type FormValues = Omit<ServerConnection, 'slug' | 'engine'> &
  Omit<FileConnection, 'slug' | 'engine'> & { engine: DatabaseEngine };

/** The label points at the input, which a compact group keeps from being the item's own control. */
const FILE_INPUT_ID = 'connection-file';

/** An emptied port reads `null`, an emptied user `''`: neither is stored, so `~/.ssh/config` decides. */
function withoutBlankSshFields({ host, port, user }: SshTunnel): SshTunnel {
  return {
    host,
    ...(port != null && { port }),
    ...(user?.trim() && { user: user.trim() }),
  };
}

/** The connection the submitted fields describe, each engine keeping its own. */
function toConnection({
  engine,
  name,
  color,
  group,
  file,
  ...server
}: FormValues): ConnectionObjectWithoutSlug {
  // a blank group is no group
  const identity = { name, color, group: group?.trim() || undefined };

  if (isFileEngine(engine)) {
    return { ...identity, engine, file };
  }

  return {
    ...server,
    ...identity,
    engine,
    ...(server.ssh && { ssh: withoutBlankSshFields(server.ssh) }),
  };
}

function ConnectionForm({
  connection,
  group,
  url,
  engine: pickedEngine,
}: Props) {
  const pasted = url && connectionFromUrl(url, { name: url.host });
  const engine =
    connection?.engine ??
    pasted?.engine ??
    pickedEngine ??
    DatabaseEngine.MySQL;
  const server = connection && !opensFile(connection) ? connection : pasted;
  const serverEngine =
    server?.engine ?? (isFileEngine(engine) ? DatabaseEngine.MySQL : engine);
  const initialValues: FormValues = {
    name: connection?.name ?? pasted?.name ?? '',
    engine,
    host: server?.host ?? 'localhost',
    port: server?.port ?? SERVER_DEFAULTS[serverEngine].port,
    user: server?.user ?? SERVER_DEFAULTS[serverEngine].user,
    database: server?.database ?? DEFAULT_POSTGRES_DATABASE,
    ssl: server?.ssl ?? SslMode.Disable,
    color: connection?.color,
    group: connection?.group ?? group,
    ssh: server?.ssh,
    // the stored password is a ciphertext the renderer never sees in clear: left empty, it is kept as it is
    password: pasted?.password ?? '',
    file: connection && opensFile(connection) ? connection.file : '',
  };

  const { t } = useTranslation();
  const { configuration, editConnection } = useConfiguration();
  const addConnection = useAddConnection();
  const deletion = useConnectionDeletion();
  const connectionTest = useConnectionTest(connection?.slug);
  const navigate = useNavigate();
  const [form] = Form.useForm<FormValues>();
  const chosenEngine = Form.useWatch('engine', form) ?? engine;
  const chosenSsl = Form.useWatch('ssl', form) ?? initialValues.ssl;
  const [route, setRoute] = useState(server?.ssh ? Route.Ssh : Route.Direct);

  // a field still holding the other engine's default follows the engine, one the user typed stays
  const followEngine = (changed: Partial<FormValues>): void => {
    if (changed.engine === undefined || isFileEngine(changed.engine)) {
      return;
    }

    const next = SERVER_DEFAULTS[changed.engine];
    const previous = Object.values(SERVER_DEFAULTS).filter((d) => d !== next);
    // read from the store: the values handed to `onValuesChange` leave out the fields a file engine unmounted
    const port: unknown = form.getFieldValue('port');
    const user: unknown = form.getFieldValue('user');

    form.setFieldsValue({
      ...(previous.some((d) => d.port === port) && { port: next.port }),
      ...(previous.some((d) => d.user === user) && { user: next.user }),
    });
  };

  const browseFile = async (): Promise<void> => {
    const file = await window.config.pickDatabaseFile(
      form.getFieldValue('file') || undefined
    );

    if (file !== null) {
      form.setFields([{ name: 'file', value: file, errors: [] }]);
      connectionTest.reset();
    }
  };

  // an outcome holds for the fields it tested only
  const handleValuesChange = (changed: Partial<FormValues>): void => {
    followEngine(changed);
    connectionTest.reset();
  };

  const testConnection = async (): Promise<void> => {
    let values: FormValues;

    try {
      values = await form.validateFields();
    } catch {
      // the fields missing are marked
      return;
    }

    connectionTest.run(toConnection(values));
  };

  const handleSubmit = (values: FormValues): void => {
    const formData = toConnection(values);

    if (connection) {
      // edit connection
      editConnection(connection.slug, formData);

      navigate('/connect');
      return;
    }

    addConnection(formData);
  };

  // the fields the URL holds replace the form's, a missing port taking the engine's
  const fillFromUrl = ({
    engine,
    port,
    ...fields
  }: ConnectionUrlFields): void => {
    followEngine({ engine });
    connectionTest.reset();

    const name: unknown = form.getFieldValue('name');

    form.setFieldsValue({
      engine,
      port: port ?? SERVER_DEFAULTS[engine].port,
      ...fields,
      ...((typeof name !== 'string' || name.trim() === '') && {
        name: fields.host,
      }),
    });
  };

  return (
    <WideFramedRegion>
      <RegionHeader>
        <RegionName>
          {connection
            ? t('connection.form.title.edit', { name: connection.name })
            : t('connection.form.title.create')}
        </RegionName>
      </RegionHeader>

      <RegionBody>
        <Form
          layout="vertical"
          requiredMark={false}
          styles={{ label: LABEL }}
          initialValues={initialValues}
          onFinish={handleSubmit}
          onValuesChange={handleValuesChange}
          form={form}
        >
          <Bands>
            <IdentityBand>
              <Form.Item
                name="name"
                label={t('connection.form.name.label')}
                rules={[{ required: true }]}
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
                  options={groupNames(
                    Object.values(configuration.connections)
                  ).map((value) => ({ value }))}
                />
              </Form.Item>

              <Form.Item
                name="color"
                label={t('connection.form.color.label')}
                style={ITEM}
              >
                <ConnectionColorField />
              </Form.Item>
            </IdentityBand>

            <Band>
              <ConnectionUrlField onFill={fillFromUrl} />
            </Band>

            <Columns>
              <Column>
                <ColumnName>
                  {isFileEngine(chosenEngine)
                    ? t('connection.form.section.database')
                    : t('connection.form.section.server')}
                </ColumnName>

                {/* first, since it reconfigures what follows; the words are in the control, so no label */}
                <Form.Item name="engine" style={ITEM}>
                  <Segmented
                    block
                    // each segment starts from its name, so the longest is not cut
                    styles={{ item: { flex: 'auto' } }}
                    options={Object.values(DatabaseEngine).map((value) => ({
                      value,
                      label: t('connection.engine.name', { engine: value }),
                      icon: <EngineLogo engine={value} />,
                    }))}
                  />
                </Form.Item>

                {isFileEngine(chosenEngine) ? (
                  <Form.Item
                    label={t('connection.form.file.label')}
                    htmlFor={FILE_INPUT_ID}
                    style={ITEM}
                  >
                    <Space.Compact block>
                      <Form.Item
                        name="file"
                        rules={[{ required: true }]}
                        noStyle
                      >
                        <Input id={FILE_INPUT_ID} />
                      </Form.Item>

                      <Button onClick={() => void browseFile()}>
                        {t('connection.form.file.browse')}
                      </Button>
                    </Space.Compact>
                  </Form.Item>
                ) : (
                  <>
                    <Flex gap={space.sm}>
                      <Form.Item
                        name="host"
                        label={t('connection.form.host.label')}
                        rules={[{ required: true }]}
                        style={{ ...ITEM, flex: 1 }}
                      >
                        <Input />
                      </Form.Item>

                      <Form.Item
                        name="port"
                        label={t('connection.form.port.label')}
                        rules={[{ required: true }]}
                        style={PORT}
                      >
                        <InputNumber
                          min={1}
                          max={65535}
                          precision={0}
                          controls={false}
                          style={{ width: '100%' }}
                        />
                      </Form.Item>
                    </Flex>

                    {/* a PostgreSQL connection opens one database, whose schemas the app browses */}
                    {chosenEngine === DatabaseEngine.PostgreSQL && (
                      <Form.Item
                        name="database"
                        label={t('connection.form.database.label')}
                        rules={[{ required: true }]}
                        style={ITEM}
                      >
                        <Input />
                      </Form.Item>
                    )}

                    <Form.Item
                      name="user"
                      label={t('connection.form.user.label')}
                      rules={[{ required: true }]}
                      style={ITEM}
                    >
                      <Input />
                    </Form.Item>

                    <Form.Item
                      name="password"
                      label={t('connection.form.password.label')}
                      style={ITEM}
                    >
                      <Input
                        type="password"
                        placeholder={
                          connection
                            ? t('connection.form.password.placeholder')
                            : undefined
                        }
                      />
                    </Form.Item>
                  </>
                )}
              </Column>

              {!isFileEngine(chosenEngine) && (
                <Column>
                  <ColumnName>
                    {t('connection.form.section.network')}
                  </ColumnName>

                  <Form.Item
                    label={t('connection.form.route.label')}
                    extra={t('connection.form.route.help', { route })}
                    style={ITEM}
                  >
                    <Segmented
                      block
                      value={route}
                      onChange={(value) => {
                        setRoute(value);
                        connectionTest.reset();
                      }}
                      options={Object.values(Route).map((value) => ({
                        value,
                        label: t('connection.form.route.option', {
                          route: value,
                        }),
                      }))}
                    />
                  </Form.Item>

                  {route === Route.Ssh && (
                    <>
                      <Flex gap={space.sm}>
                        <Form.Item
                          name={['ssh', 'host']}
                          label={t('connection.form.ssh.host.label')}
                          rules={[{ required: true }]}
                          style={{ ...ITEM, flex: 1 }}
                        >
                          <Input />
                        </Form.Item>

                        <Form.Item
                          name={['ssh', 'port']}
                          label={t('connection.form.port.label')}
                          style={PORT}
                        >
                          <InputNumber
                            placeholder="22"
                            min={1}
                            max={65535}
                            precision={0}
                            controls={false}
                            style={{ width: '100%' }}
                          />
                        </Form.Item>
                      </Flex>

                      <Form.Item
                        name={['ssh', 'user']}
                        label={t('connection.form.ssh.user.label')}
                        style={ITEM}
                      >
                        <Input
                          placeholder={t(
                            'connection.form.ssh.user.placeholder'
                          )}
                        />
                      </Form.Item>
                    </>
                  )}

                  <Form.Item
                    name="ssl"
                    label={t('connection.form.ssl.label')}
                    extra={t('connection.form.ssl.help', { mode: chosenSsl })}
                    style={ITEM}
                  >
                    <Segmented
                      block
                      options={Object.values(SslMode).map((mode) => ({
                        value: mode,
                        label: t('connection.form.ssl.mode', { mode }),
                      }))}
                    />
                  </Form.Item>
                </Column>
              )}
            </Columns>

            <Band>
              {/* deleting stands apart, at the far end from saving */}
              <Flex align="center" gap={space.lg}>
                {connection && (
                  <Button danger onClick={deletion.askConfirmation}>
                    {t('connection.form.action.delete')}
                  </Button>
                )}

                <ConnectionTestResult outcome={connectionTest.outcome} />

                <Flex align="center" gap={space.sm}>
                  <Button
                    type="text"
                    size="small"
                    onClick={() => {
                      navigate(-1);
                    }}
                  >
                    {t('cancel')}
                  </Button>

                  <Button
                    loading={
                      connectionTest.outcome.status ===
                      ConnectionTestStatus.Testing
                    }
                    onClick={() => void testConnection()}
                  >
                    {t('connection.form.action.test')}
                  </Button>

                  <ActionButton htmlType="submit">
                    {getSubmitButtonLabel(t, connection)}
                  </ActionButton>
                </Flex>
              </Flex>
            </Band>
          </Bands>
        </Form>
      </RegionBody>

      {connection && (
        <Modal
          open={deletion.isConfirmOpen}
          title={t('connection.delete.title', { name: connection.name })}
          okText={t('connection.delete.confirm')}
          // Enter deletes, Escape cancels
          okButtonProps={{ danger: true, autoFocus: true }}
          cancelText={t('cancel')}
          confirmLoading={deletion.isDeleting}
          onOk={() => void deletion.confirm(connection.slug)}
          onCancel={deletion.cancel}
          destroyOnHidden
        >
          <Typography.Paragraph>
            {t('connection.delete.description')}
          </Typography.Paragraph>
        </Modal>
      )}
    </WideFramedRegion>
  );
}

export default ConnectionForm;
