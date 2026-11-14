// Reusable table: global search, sortable headers (aria-sort), pagination. TanStack Table v8.
import { useState } from 'react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button } from './ui/button.jsx';
import { Input } from './ui/form.jsx';
import { Skeleton, Table, TBody, Td, Th, THead, Tr } from './ui/misc.jsx';
import { tr } from '../i18n/index.js';

export function DataTable({ columns, data, loading, searchPlaceholder = tr('Rechercher…'), pageSize = 10, toolbar, empty = tr('Aucun résultat.'), initialSort = [] }) {
  const [sorting, setSorting] = useState(initialSort);
  const [globalFilter, setGlobalFilter] = useState('');
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table manages its own memoisation
  const table = useReactTable({
    data: data || [],
    columns,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });
  const { pageIndex } = table.getState().pagination;
  const rows = table.getRowModel().rows;
  const total = table.getFilteredRowModel().rows.length;

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
        <div className="relative min-w-56 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
          <Input aria-label={searchPlaceholder} placeholder={searchPlaceholder} className="pl-9" value={globalFilter} onChange={(e) => { setGlobalFilter(e.target.value); table.setPageIndex(0); }} />
        </div>
        {toolbar}
      </div>
      <Table>
        <THead>
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>
              {hg.headers.map((h) => {
                const sorted = h.column.getIsSorted();
                return (
                  <Th key={h.id} className={h.column.columnDef.meta?.className} aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}>
                    {h.column.getCanSort() ? (
                      <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-fg" onClick={h.column.getToggleSortingHandler()}>
                        {flexRender(h.column.columnDef.header, h.getContext())}
                        {sorted === 'asc' ? <ArrowUp className="size-3" aria-hidden="true" /> : sorted === 'desc' ? <ArrowDown className="size-3" aria-hidden="true" /> : <ArrowUpDown className="size-3 opacity-50" aria-hidden="true" />}
                      </button>
                    ) : flexRender(h.column.columnDef.header, h.getContext())}
                  </Th>
                );
              })}
            </tr>
          ))}
        </THead>
        <TBody>
          {loading ? Array.from({ length: 4 }, (_, i) => (
            <Tr key={i}><Td colSpan={columns.length}><Skeleton className="h-6" /></Td></Tr>
          )) : rows.map((r) => (
            <Tr key={r.id} className="hover:bg-panel-hover/50">
              {r.getVisibleCells().map((c) => <Td key={c.id} className={c.column.columnDef.meta?.className}>{flexRender(c.column.columnDef.cell, c.getContext())}</Td>)}
            </Tr>
          ))}
          {!loading && !rows.length ? <Tr><Td colSpan={columns.length} className="py-10 text-center text-sm text-fg-muted">{empty}</Td></Tr> : null}
        </TBody>
      </Table>
      {total > pageSize ? (
        <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-fg-muted">
          <span>{pageIndex * pageSize + 1}–{Math.min(total, (pageIndex + 1) * pageSize)} {tr('sur')} {total}</span>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon-sm" aria-label={tr('Page précédente')} onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft /></Button>
            <Button variant="ghost" size="icon-sm" aria-label={tr('Page suivante')} onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight /></Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
