import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import { DatabaseEngine, opensFile } from '../../../sql/engine';
import { useAddConnection } from './useAddConnection';

export interface SampleDatabase {
  /** copies the sample database for the user if need be, then opens its connection, saved unlisted on the first call */
  open: () => Promise<void>;
  /** the copy is under way */
  pending: boolean;
  /** the last copy failed */
  failed: boolean;
}

/** The sample database the app ships, opened as a connection of its own that the home page does not list. */
export function useSampleDatabase(): SampleDatabase {
  const { t } = useTranslation();
  const { configuration } = useConfiguration();
  const addConnection = useAddConnection();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const open = async (): Promise<void> => {
    setPending(true);
    setFailed(false);

    let file: string;

    try {
      file = await window.sampleDatabase.copy();
    } catch {
      setFailed(true);

      return;
    } finally {
      setPending(false);
    }

    const saved = Object.values(configuration.connections).find(
      (connection) => opensFile(connection) && connection.file === file
    );

    if (saved) {
      navigate(`/connections/${saved.slug}`);
    } else {
      addConnection({
        name: t('connection.sample.name'),
        engine: DatabaseEngine.SQLite,
        file,
        sample: true,
      });
    }
  };

  return { open, pending, failed };
}
