import { createContext, use } from 'react';
import type { Relation } from '../sql/dialect/metadata';

/** The tables, views and other relations of the current database, sorted by name. */
export type TableListContext = Array<Relation>;

const TableListContext = createContext<TableListContext | null>(null);

export function TableListContextProvider({
  children,
  tableList,
}: {
  children: React.ReactNode;
  tableList: TableListContext;
}) {
  return <TableListContext value={tableList}>{children}</TableListContext>;
}

export function useTableListContext(): TableListContext {
  const context = use(TableListContext);

  if (context === null) {
    throw new Error(
      'useTableListContext must be used inside a TableListContextProvider'
    );
  }

  return context;
}
