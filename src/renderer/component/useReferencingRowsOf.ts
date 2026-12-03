import { useConnectionContext } from '../../contexts/ConnectionContext';
import { useDialect } from '../hooks/useDialect';
import {
  type ReferencingRowsReader,
  referencingRowsOf,
} from './referencingRows';

/** Reads the rows keys point at a row with, on the connection the app is on. */
export function useReferencingRowsOf(): ReferencingRowsReader {
  const dialect = useDialect();
  const { currentConnectionSlug } = useConnectionContext();

  return (keys, valueOf) =>
    referencingRowsOf(dialect, currentConnectionSlug ?? '', keys, valueOf);
}
