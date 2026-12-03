import { useForeignKeysContext } from '../../../contexts/ForeignKeysContext';
import {
  type ReferencedField,
  type RowField,
  referencedFields,
} from '../referencingRows';
import { useReferencingRowsOf } from '../useReferencingRowsOf';

/** Reads the rows pointing at a row from its fields, on the connection and the database the app is on. */
export function useReferencedFieldsOf(): (
  rowFields: ReadonlyArray<RowField>
) => Array<ReferencedField> {
  const rowsOf = useReferencingRowsOf();
  const foreignKeys = useForeignKeysContext();

  return (rowFields) => referencedFields(rowsOf, foreignKeys, rowFields);
}
