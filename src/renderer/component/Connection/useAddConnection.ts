import { useNavigate } from 'react-router';
import { uniqueSlug } from '../../../configuration/utils';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import type { ConnectionObjectWithoutSlug } from '../../../sql/types';

/** Saves a new connection, then opens it. */
export function useAddConnection(): (
  connection: ConnectionObjectWithoutSlug
) => void {
  const { configuration, addConnectionToConfig } = useConfiguration();
  const navigate = useNavigate();

  return (connection) => {
    addConnectionToConfig(connection);

    // the connection is saved under the slug of its name, and that is what the
    // route reads: `docker (dev)` lives at `/connections/docker-dev`. The
    // connections here are the ones of before the add, the same set the main
    // process resolved the slug against.
    navigate(
      `/connections/${uniqueSlug(connection.name, Object.keys(configuration.connections))}`
    );
  };
}
